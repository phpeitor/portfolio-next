// Intro reservations.
//
//   GET  /api/intro  → { taken: string[] }   starts already reserved (ISO)
//   POST /api/intro  { start, name, contact } reserve a start
//        201 { start, room }
//        409 { reason: "taken" | "invalid", suggestion, taken }
//        400 bad request · 429 too many requests
//
// The response never includes other visitors' data: only times.
import { NextResponse } from "next/server"

import { parseContact } from "@/lib/intro-contact"
import { reserve, takenStarts } from "@/lib/intro-store"

export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" }

// Light abuse guard: a handful of reservations per address per hour. Kept in
// memory, so it resets with the process — it only needs to slow a script down.
const WINDOW_MS = 60 * 60_000
const MAX_PER_WINDOW = 5
const hits = new Map<string, number[]>()

function allowed(key: string, nowMs: number): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => nowMs - t < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(key, recent)
    return false
  }
  recent.push(nowMs)
  hits.set(key, recent)
  if (hits.size > 5000) hits.clear()
  return true
}

const iso = (list: number[]): string[] =>
  list.map((ms) => new Date(ms).toISOString())

export async function GET(): Promise<NextResponse> {
  try {
    const taken = await takenStarts(Date.now())
    return NextResponse.json({ taken: iso(taken) }, { headers: NO_STORE })
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 500, headers: NO_STORE })
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const nowMs = Date.now()

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400, headers: NO_STORE })
  }
  const { start, name, contact } = (body ?? {}) as {
    start?: unknown
    name?: unknown
    contact?: unknown
  }
  const startMs = typeof start === "string" ? Date.parse(start) : NaN
  const cleanContact = typeof contact === "string" ? parseContact(contact) : null
  if (
    !Number.isFinite(startMs) ||
    (name !== undefined && typeof name !== "string") ||
    !cleanContact
  ) {
    return NextResponse.json({ error: "bad-request" }, { status: 400, headers: NO_STORE })
  }
  // Plain text only, bounded.
  const cleanName = (name ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, 80)

  const address =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  if (!allowed(address, nowMs)) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429, headers: NO_STORE })
  }

  try {
    const result = await reserve(startMs, cleanName, cleanContact, nowMs)
    if (!result.ok) {
      return NextResponse.json(
        {
          reason: result.reason,
          suggestion: new Date(result.suggestion).toISOString(),
          taken: iso(result.taken),
        },
        { status: 409, headers: NO_STORE }
      )
    }
    return NextResponse.json(
      { start: result.booking.start, room: result.booking.room },
      { status: 201, headers: NO_STORE }
    )
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 500, headers: NO_STORE })
  }
}
