// Server-only persistence for intro reservations: one JSON file on disk.
//
// The site runs as a single Node process, so an in-process queue is enough to
// make read → check → write atomic: two visitors asking for the same time are
// handled one after the other and the second one is refused. Writes go to a
// temp file first and are renamed into place, so a crash never leaves a
// half-written file.
//
// The file holds visitor names, so it lives outside the repo's tracked files
// (data/ is git-ignored). Override the location with INTRO_BOOKINGS_FILE.
import { randomBytes, randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"

import { INTRO_MINUTES } from "@/lib/content"
import { isBookable, nearestBookable } from "@/lib/intro-rules"

export type IntroBooking = {
  id: string
  /** Start of the call, ISO 8601 UTC. */
  start: string
  name: string
  /** Meeting room name; the link is MEETING_BASE_URL + "/" + room. */
  room: string
  createdAt: string
}

const FILE =
  process.env.INTRO_BOOKINGS_FILE ??
  path.join(process.cwd(), "data", "intro-bookings.json")

let queue: Promise<unknown> = Promise.resolve()
function locked<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task)
  queue = run.catch(() => undefined)
  return run
}

async function readAll(): Promise<IntroBooking[]> {
  let raw: string
  try {
    raw = await fs.readFile(FILE, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }
  // A file that doesn't parse is left alone and reported: never overwrite it.
  const data: unknown = JSON.parse(raw)
  if (!Array.isArray(data)) throw new Error("intro bookings file is not a list")
  return data as IntroBooking[]
}

async function writeAll(list: IntroBooking[]): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true })
  const tmp = `${FILE}.${process.pid}.tmp`
  await fs.writeFile(tmp, `${JSON.stringify(list, null, 2)}\n`, "utf8")
  await fs.rename(tmp, FILE)
}

/** Starts (epoch ms) of the calls that have not finished yet. */
function upcomingStarts(list: IntroBooking[], nowMs: number): number[] {
  return list
    .map((booking) => Date.parse(booking.start))
    .filter((start) => start + INTRO_MINUTES * 60_000 > nowMs)
}

export function takenStarts(nowMs: number): Promise<number[]> {
  return locked(async () => upcomingStarts(await readAll(), nowMs))
}

/** Unique, unguessable room name, e.g. "amvsoft-intro-k3f9x2ab7q". */
function createRoom(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789"
  const id = Array.from(randomBytes(10), (b) => alphabet[b % alphabet.length])
  return `amvsoft-intro-${id.join("")}`
}

export type ReserveResult =
  | { ok: true; booking: IntroBooking }
  | {
      ok: false
      /** taken: someone else has it. invalid: outside the rules. */
      reason: "taken" | "invalid"
      /** Nearest start that would be accepted (epoch ms). */
      suggestion: number
      taken: number[]
    }

export function reserve(
  startMs: number,
  name: string,
  nowMs: number
): Promise<ReserveResult> {
  return locked(async () => {
    const list = await readAll()
    const taken = upcomingStarts(list, nowMs)
    if (!isBookable(startMs, nowMs, taken)) {
      return {
        ok: false,
        reason: isBookable(startMs, nowMs) ? "taken" : "invalid",
        suggestion: nearestBookable(startMs, nowMs, taken),
        taken,
      }
    }
    const booking: IntroBooking = {
      id: randomUUID(),
      start: new Date(startMs).toISOString(),
      name,
      room: createRoom(),
      createdAt: new Date(nowMs).toISOString(),
    }
    await writeAll([...list, booking])
    return { ok: true, booking }
  })
}
