// Administration of intro reservations. Every request must carry the admin
// token (INTRO_ADMIN_TOKEN) as "Authorization: Bearer <token>". Without the
// variable set, the endpoint is closed to everyone.
//
//   GET   /api/intro/admin  → { bookings: IntroBooking[], visits: SiteStats | null }
//   PATCH /api/intro/admin  { id, action, start? }
//         action: confirm | cancel | reopen | reschedule (needs start, ISO)
//         200 { booking } · 409 { reason, suggestion? } · 404
//   401 wrong token · 429 too many wrong tokens · 503 not configured
import { createHash, timingSafeEqual } from "node:crypto"

import { NextResponse } from "next/server"

import { adminUpdate, listAll, type AdminChange } from "@/lib/intro-store"
import { readStats } from "@/lib/site-stats"

export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" }
const json = (body: unknown, status = 200): NextResponse =>
  NextResponse.json(body, { status, headers: NO_STORE })

// Guessing guard: a few wrong tokens per address, then a pause.
const WINDOW_MS = 15 * 60_000
const MAX_FAILURES = 8
const failures = new Map<string, number[]>()

function addressOf(request: Request): string {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  )
}

const digest = (value: string): Buffer =>
  createHash("sha256").update(value).digest()

/** Null when the caller may proceed; otherwise the response to send. */
function guard(request: Request): NextResponse | null {
  const expected = process.env.INTRO_ADMIN_TOKEN
  if (!expected || expected.length < 16) return json({ error: "not-configured" }, 503)

  const nowMs = Date.now()
  const address = addressOf(request)
  const recent = (failures.get(address) ?? []).filter((t) => nowMs - t < WINDOW_MS)
  if (recent.length >= MAX_FAILURES) return json({ error: "rate-limited" }, 429)

  const header = request.headers.get("authorization") ?? ""
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : ""
  // Compare digests, so timing says nothing about the token.
  if (given && timingSafeEqual(digest(given), digest(expected))) return null

  recent.push(nowMs)
  failures.set(address, recent)
  if (failures.size > 5000) failures.clear()
  return json({ error: "unauthorized" }, 401)
}

export async function GET(request: Request): Promise<NextResponse> {
  const denied = guard(request)
  if (denied) return denied
  try {
    const [bookings, visits] = await Promise.all([
      listAll(),
      // The reservations matter more: show them even if the counter fails.
      readStats().catch(() => null),
    ])
    return json({ bookings, visits })
  } catch {
    return json({ error: "unavailable" }, 500)
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const denied = guard(request)
  if (denied) return denied

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: "bad-request" }, 400)
  }
  const { id, action, start } = (body ?? {}) as {
    id?: unknown
    action?: unknown
    start?: unknown
  }
  if (typeof id !== "string" || typeof action !== "string") {
    return json({ error: "bad-request" }, 400)
  }

  let change: AdminChange
  if (action === "confirm" || action === "cancel" || action === "reopen") {
    change = { action }
  } else if (action === "reschedule") {
    const startMs = typeof start === "string" ? Date.parse(start) : NaN
    if (!Number.isFinite(startMs)) return json({ error: "bad-request" }, 400)
    change = { action, startMs }
  } else {
    return json({ error: "bad-request" }, 400)
  }

  try {
    const result = await adminUpdate(id, change, Date.now())
    if (result.ok) return json({ booking: result.booking })
    if (result.reason === "not-found") return json({ error: "not-found" }, 404)
    return json(
      {
        reason: result.reason,
        suggestion:
          result.suggestion === undefined
            ? undefined
            : new Date(result.suggestion).toISOString(),
      },
      409
    )
  } catch {
    return json({ error: "unavailable" }, 500)
  }
}
