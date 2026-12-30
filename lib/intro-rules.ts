// Rules for "Book a 20-min intro", shared by the dialog (to guide the pick)
// and the API (the source of truth): how far ahead, on a working day, inside
// which hours, and never on top of another reservation. Pure functions over epoch ms.
import {
  INTRO_MINUTES,
  STUDIO_DAYS_OFF,
  STUDIO_HOURS,
  STUDIO_TIMEZONE,
} from "@/lib/content"
import { isPeruHoliday } from "@/lib/holidays-pe"

/** A request must be at least this far ahead… */
export const LEAD_MINUTES = 30
/** …and starts on a multiple of this. */
export const SLOT_MINUTES = 15

const MINUTE = 60_000
const SLOT = SLOT_MINUTES * MINUTE

const toMinutes = (clock: string): number => {
  const [h, m] = clock.split(":").map(Number)
  return h * 60 + m
}
const OPEN_MIN = toMinutes(STUDIO_HOURS.open)
const CLOSE_MIN = toMinutes(STUDIO_HOURS.close)

const studioClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: STUDIO_TIMEZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/** Minutes past midnight in the developer's timezone, and whether that day is
 *  a working one: Monday to Friday, not a national holiday or a day off. */
function studioTime(ms: number): { minutes: number; workday: boolean } {
  const parts = studioClock.formatToParts(new Date(ms))
  const read = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)
  const [year, month, day] = [read("year"), read("month"), read("day")]
  const date = new Date(Date.UTC(year, month - 1, day))
  const weekday = date.getUTCDay()
  return {
    minutes: read("hour") * 60 + read("minute"),
    workday:
      weekday !== 0 &&
      weekday !== 6 &&
      !isPeruHoliday(year, month, day) &&
      !STUDIO_DAYS_OFF.includes(date.toISOString().slice(0, 10)),
  }
}

/** First moment a call may start after `nowMs`: lead time, on a slot. */
export function earliestSlot(nowMs: number): number {
  return Math.ceil((nowMs + LEAD_MINUTES * MINUTE) / SLOT) * SLOT
}

/** Two calls collide when they start less than one call apart. */
export function overlaps(a: number, b: number): boolean {
  return Math.abs(a - b) < INTRO_MINUTES * MINUTE
}

/**
 * The nearest bookable start at or after `ms`: on a slot, not before the
 * earliest one, on a working day, with the whole call inside the studio's
 * hours, and clear of every start in `taken`. The studio's timezone has no daylight saving, so
 * shifting by minutes is exact.
 */
export function nearestBookable(
  ms: number,
  nowMs: number,
  taken: readonly number[] = []
): number {
  let at = Math.ceil(Math.max(ms, earliestSlot(nowMs)) / SLOT) * SLOT
  // Bounded: a fully booked stretch simply walks forward slot by slot.
  for (let i = 0; i < 5000; i++) {
    const { minutes, workday } = studioTime(at)
    if (workday && minutes < OPEN_MIN) {
      at += (OPEN_MIN - minutes) * MINUTE
      continue
    }
    if (!workday || minutes + INTRO_MINUTES > CLOSE_MIN) {
      // Closed or too late that day: first slot of the next one.
      at += (24 * 60 - minutes + OPEN_MIN) * MINUTE
      continue
    }
    if (taken.some((start) => overlaps(start, at))) {
      at += SLOT
      continue
    }
    return at
  }
  return at
}

// --- <input type="date|time"> helpers (the device's own clock) -------------
const pad = (n: number): string => String(n).padStart(2, "0")

/** yyyy-mm-dd in the device's calendar. */
export function toDateInput(ms: number): string {
  const date = new Date(ms)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** hh:mm in the device's clock. */
export function toTimeInput(ms: number): string {
  const date = new Date(ms)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Epoch ms for a date + time input pair; NaN while either is empty. */
export function parsePick(day: string, time: string): number {
  return day && time ? new Date(`${day}T${time}`).getTime() : NaN
}

export function isBookable(
  ms: number,
  nowMs: number,
  taken: readonly number[] = []
): boolean {
  return Number.isFinite(ms) && nearestBookable(ms, nowMs, taken) === ms
}

// --- Administrator ---------------------------------------------------------
// The administrator may make exceptions: no lead time, any day, any hour. Only
// the past and other reservations are off limits.

/** The nearest start at or after `ms` the administrator may use. */
export function nearestFree(
  ms: number,
  nowMs: number,
  taken: readonly number[] = []
): number {
  let at = Math.ceil(Math.max(ms, nowMs) / SLOT) * SLOT
  while (taken.some((start) => overlaps(start, at))) at += SLOT
  return at
}

export function isFree(
  ms: number,
  nowMs: number,
  taken: readonly number[] = []
): boolean {
  return Number.isFinite(ms) && nearestFree(ms, nowMs, taken) === ms
}

/** Whether a call starting at `ms` fits the hours offered to visitors. */
export function inStudioHours(ms: number): boolean {
  const { minutes, workday } = studioTime(ms)
  return (
    workday && minutes >= OPEN_MIN && minutes + INTRO_MINUTES <= CLOSE_MIN
  )
}

/** Spacing of the times offered to visitors. Coarser than SLOT_MINUTES, so a
 *  day reads as a short list. */
const OFFER = 30 * MINUTE

/** Local midnight `offset` days after the day holding `ms` (device's clock). */
export function startOfDay(ms: number, offset = 0): number {
  const date = new Date(ms)
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + offset
  ).getTime()
}

/** Free starts to offer within the device's calendar day starting at `dayMs`. */
export function freeSlots(
  dayMs: number,
  nowMs: number,
  taken: readonly number[] = []
): number[] {
  const end = startOfDay(dayMs, 1)
  const free: number[] = []
  for (let at = Math.ceil(dayMs / OFFER) * OFFER; at < end; at += OFFER) {
    if (isBookable(at, nowMs, taken)) free.push(at)
  }
  return free
}
