// Server-only visit counter: daily totals in one JSON file, nothing about who.
//
// A person counts once a day per event. To tell, their address and browser are
// hashed with a random salt that lives only in memory and changes every day;
// neither the hash nor the address is ever written or logged. A restart forgets
// them, so someone who comes back after it that day counts twice.
//
// Override the location of the file with SITE_STATS_FILE.
import { createHash, randomBytes } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"

import { STUDIO_TIMEZONE } from "@/lib/content"
import type { Language } from "@/lib/i18n"

export type SiteEvent = "visit" | "open"
export type DayStats = {
  /** Visitors to the home page, by language of the address. */
  visits: Partial<Record<Language, number>>
  /** Visitors who opened the booking form. */
  opens: number
}
/** By day in the studio's timezone, "2026-12-30". */
export type SiteStats = Record<string, DayStats>

const FILE =
  process.env.SITE_STATS_FILE ??
  path.join(process.cwd(), "data", "site-stats.json")

// Bounds what one address, or a flood of them, can add in a day.
const MAX_PER_ADDRESS = 40
const MAX_SEEN = 50_000

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIMEZONE })

let today = { day: "", salt: randomBytes(16) }
const seen = new Set<string>()
const perAddress = new Map<string, number>()

const hash = (value: string): string =>
  createHash("sha256").update(today.salt).update(value).digest("base64")

/** False when this person was already counted today for this event. */
function isNew(event: SiteEvent, address: string, agent: string): boolean {
  const key = hash(`${event}\n${address}\n${agent}`)
  const from = hash(address)
  const count = perAddress.get(from) ?? 0
  if (seen.has(key) || seen.size >= MAX_SEEN || count >= MAX_PER_ADDRESS) {
    return false
  }
  seen.add(key)
  perAddress.set(from, count + 1)
  return true
}

// Read once, then kept in memory: this process is the only writer.
let loaded: Promise<SiteStats> | null = null
function load(): Promise<SiteStats> {
  loaded ??= fs
    .readFile(FILE, "utf8")
    // A file that doesn't parse is reported and never overwritten.
    .then((raw) => JSON.parse(raw) as SiteStats)
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return {}
      loaded = null
      throw error
    })
  return loaded
}

let writing: Promise<void> = Promise.resolve()
function save(stats: SiteStats): Promise<void> {
  const task = async (): Promise<void> => {
    await fs.mkdir(path.dirname(FILE), { recursive: true })
    const tmp = `${FILE}.${process.pid}.tmp`
    await fs.writeFile(tmp, `${JSON.stringify(stats)}\n`, "utf8")
    await fs.rename(tmp, FILE)
  }
  const run = writing.then(task)
  writing = run.catch(() => undefined)
  return run
}

export async function countEvent(
  event: SiteEvent,
  language: Language,
  address: string,
  agent: string
): Promise<void> {
  const stats = await load()
  const day = dayKey.format(new Date())
  if (day !== today.day) {
    today = { day, salt: randomBytes(16) }
    seen.clear()
    perAddress.clear()
  }
  if (!isNew(event, address, agent)) return
  const entry = (stats[day] ??= { visits: {}, opens: 0 })
  if (event === "visit") {
    entry.visits[language] = (entry.visits[language] ?? 0) + 1
  } else {
    entry.opens += 1
  }
  await save(stats)
}

export const readStats = load
