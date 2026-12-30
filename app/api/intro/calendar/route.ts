// GET /api/intro/calendar?start=<ISO>&room=<room> → the intro as an .ics file.
//
// A real URL instead of a file built in the browser, because phones only offer
// to add the event when it is served as text/calendar. It reads nothing from
// the reservations: it formats what the visitor already has.
import { ROOM_PATTERN, icsFile } from "@/lib/intro-calendar"

export function GET(request: Request): Response {
  const query = new URL(request.url).searchParams
  const startMs = Date.parse(query.get("start") ?? "")
  const room = query.get("room") ?? ""
  if (!Number.isFinite(startMs) || !ROOM_PATTERN.test(room)) {
    return new Response("Bad request", { status: 400 })
  }
  return new Response(icsFile(startMs, room, Date.now()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="intro.ics"',
      "Cache-Control": "no-store",
    },
  })
}
