// Calendar entries for a reserved intro: a Google Calendar link, and an .ics
// file for the rest (Outlook, Apple), served by app/api/intro/calendar.
import { INTRO_MINUTES, MEETING_BASE_URL } from "@/lib/content"

const TITLE = "20-min intro · amvsoft.tech"

/** Room names as created in lib/intro-store.ts. */
export const ROOM_PATTERN = /^amvsoft-intro-[a-z0-9]{10}$/

/** 20270105T150000Z */
const stamp = (ms: number): string =>
  new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "")

const endOf = (startMs: number): number => startMs + INTRO_MINUTES * 60_000

export function googleCalendarHref(startMs: number, room: string): string {
  const link = `${MEETING_BASE_URL}/${room}`
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: TITLE,
    dates: `${stamp(startMs)}/${stamp(endOf(startMs))}`,
    details: link,
    location: link,
  })
  return `https://calendar.google.com/calendar/render?${query}`
}

export const icsHref = (startMs: number, room: string): string =>
  `/api/intro/calendar?${new URLSearchParams({
    start: new Date(startMs).toISOString(),
    room,
  })}`

export function icsFile(startMs: number, room: string, nowMs: number): string {
  const link = `${MEETING_BASE_URL}/${room}`
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//amvsoft.tech//Intro//EN",
    "BEGIN:VEVENT",
    `UID:${room}@amvsoft.tech`,
    `DTSTAMP:${stamp(nowMs)}`,
    `DTSTART:${stamp(startMs)}`,
    `DTEND:${stamp(endOf(startMs))}`,
    `SUMMARY:${TITLE}`,
    `LOCATION:${link}`,
    `DESCRIPTION:${link}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${TITLE}`,
    "TRIGGER:-PT15M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n")
}
