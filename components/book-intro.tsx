"use client"

import * as React from "react"
import { Dialog } from "radix-ui"
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  VideoCameraIcon,
  XIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import {
  MEETING_BASE_URL,
  STUDIO_HOURS,
  STUDIO_TIMEZONE,
  WHATSAPP_URL,
} from "@/lib/content"
import { INTL_LOCALES } from "@/lib/i18n"
import { SLOT_MINUTES, isBookable, nearestBookable } from "@/lib/intro-rules"
import { cn } from "@/lib/utils"

/*
 * "Book a 20-min intro".
 *
 * Two steps in one dialog:
 *
 *   1. The visitor picks a day and time and reserves it. The server
 *      (app/api/intro) checks the rules again, refuses a time someone else
 *      already holds, stores the reservation and creates the meeting room.
 *   2. With the time reserved, the dialog shows the meeting link and a button
 *      that opens WhatsApp with a ready-made message to the developer.
 *
 * Only bookable times can stay selected (lib/intro-rules.ts): far enough
 * ahead, with the whole call inside the studio's hours, and clear of the
 * times already reserved. A pick outside that moves forward to the nearest
 * time that fits. The message itself is sent by the visitor from their own
 * WhatsApp through a wa.me link.
 */

const FIELD =
  "h-10 w-full rounded-md border border-hairline-strong bg-canvas px-3 text-sm text-ink outline-none transition-colors placeholder:text-muted-soft focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20"

const pad = (n: number): string => String(n).padStart(2, "0")

/** yyyy-mm-dd in the visitor's own calendar. */
function toDateInput(ms: number): string {
  const date = new Date(ms)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** hh:mm in the visitor's own clock. */
function toTimeInput(ms: number): string {
  const date = new Date(ms)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function parsePick(day: string, time: string): number {
  return day && time ? new Date(`${day}T${time}`).getTime() : NaN
}

async function fetchTaken(): Promise<number[]> {
  const response = await fetch("/api/intro", { cache: "no-store" })
  if (!response.ok) return []
  const data = (await response.json()) as { taken?: string[] }
  return (data.taken ?? []).map((value) => Date.parse(value))
}

// What the line under the fields is reporting, besides the two clocks.
type Notice = "moved" | "taken" | "rate" | "error" | null

const NOTICE_TEXT: Record<Exclude<Notice, null>, string> = {
  moved: "Moved to the nearest available time.",
  taken: "That time was just taken. Moved to the next free one.",
  rate: "Too many requests. Try again later.",
  error: "Couldn't reserve the time. Try again.",
}

type Props = { className?: string }

export function BookIntro({ className }: Props): React.ReactElement {
  const { t, language } = useLanguage()
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [day, setDay] = React.useState("")
  const [time, setTime] = React.useState("10:00")
  // The visitor's clock (ms). Set when the dialog opens and refreshed while
  // it stays open, so the earliest bookable time never goes stale.
  const [nowMs, setNowMs] = React.useState(0)
  // Starts already reserved by anyone (ms), as last reported by the server.
  const [taken, setTaken] = React.useState<number[]>([])
  const [notice, setNotice] = React.useState<Notice>(null)
  const [busy, setBusy] = React.useState(false)
  // Set once the server has stored the reservation.
  const [reserved, setReserved] = React.useState<{
    start: number
    room: string
  } | null>(null)
  const [copied, setCopied] = React.useState(false)

  // Everything that depends on "now" is set when the dialog opens, never
  // during render, so server and client markup always agree.
  const onOpenChange = (next: boolean): void => {
    if (next) {
      const now = Date.now()
      const tomorrow = new Date(now)
      tomorrow.setDate(tomorrow.getDate() + 1)
      // Keep an earlier pick if it still fits; otherwise suggest tomorrow at
      // the same hour, moved into the studio's hours.
      const kept = parsePick(day, time)
      const start = isBookable(kept, now)
        ? kept
        : nearestBookable(parsePick(toDateInput(tomorrow.getTime()), time || "10:00"), now)
      setDay(toDateInput(start))
      setTime(toTimeInput(start))
      setNowMs(now)
      setNotice(null)
      setReserved(null)
      setCopied(false)
      // Then learn which times are taken and step off one if needed.
      void fetchTaken()
        .then((list) => {
          setTaken(list)
          const free = nearestBookable(start, Date.now(), list)
          if (free !== start) {
            setDay(toDateInput(free))
            setTime(toTimeInput(free))
          }
        })
        .catch(() => undefined)
    }
    setOpen(next)
  }

  React.useEffect(() => {
    if (!open) return
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [open])

  // Accept a pick, moving it forward when it is not bookable: a day or hour
  // that has gone by, a time outside the studio's hours, or a taken one.
  const pick = (nextDay: string, nextTime: string): void => {
    const now = Date.now()
    const picked = parsePick(nextDay, nextTime)
    setNowMs(now)
    if (Number.isNaN(picked)) {
      setDay(nextDay)
      setTime(nextTime)
      setNotice(null)
      return
    }
    const at = nearestBookable(picked, now, taken)
    setDay(toDateInput(at))
    setTime(toTimeInput(at))
    setNotice(at !== picked ? "moved" : null)
  }

  const when = parsePick(day, time)
  const valid = isBookable(when, nowMs, taken)
  const minDay = nowMs ? toDateInput(nearestBookable(nowMs, nowMs)) : undefined

  const locale = INTL_LOCALES[language]
  const format = (ms: number, timeZone?: string): string =>
    new Intl.DateTimeFormat(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(new Date(ms))

  const shown = reserved?.start ?? (valid ? when : NaN)
  const yours = Number.isNaN(shown) ? "" : format(shown)
  const mine = Number.isNaN(shown) ? "" : format(shown, STUDIO_TIMEZONE)

  const reserveTime = async (): Promise<void> => {
    if (busy || !valid) return
    setBusy(true)
    setNotice(null)
    try {
      const response = await fetch("/api/intro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start: new Date(when).toISOString(),
          name: name.trim(),
        }),
      })
      if (response.status === 201) {
        const data = (await response.json()) as { start: string; room: string }
        setReserved({ start: Date.parse(data.start), room: data.room })
      } else if (response.status === 409) {
        // Someone got there first, or the clock moved on: take the server's
        // view of what is free and step to its suggestion.
        const data = (await response.json()) as {
          reason: "taken" | "invalid"
          suggestion: string
          taken: string[]
        }
        const next = Date.parse(data.suggestion)
        setTaken(data.taken.map((value) => Date.parse(value)))
        setNowMs(Date.now())
        setDay(toDateInput(next))
        setTime(toTimeInput(next))
        setNotice(data.reason === "taken" ? "taken" : "moved")
      } else {
        setNotice(response.status === 429 ? "rate" : "error")
      }
    } catch {
      setNotice("error")
    } finally {
      setBusy(false)
    }
  }

  const meetingUrl = reserved ? `${MEETING_BASE_URL}/${reserved.room}` : ""
  const message = [
    t("Hi! I'd like to book a 20-min intro."),
    name.trim() ? `${t("Name")}: ${name.trim()}` : null,
    `${t("When")}: ${yours}`,
    `${t("Lima time")}: ${mine}`,
    `${t("Meeting link")}: ${meetingUrl}`,
  ]
    .filter(Boolean)
    .join("\n")
  const whatsappHref = `${WHATSAPP_URL}?text=${encodeURIComponent(message)}`

  const copy = (): void => {
    void navigator.clipboard?.writeText(meetingUrl).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>
        <Button variant="outline" className={className}>
          {t("Book a 20-min intro")}
        </Button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-overlay-ink/40 backdrop-blur-[3px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[61] max-h-[calc(100svh-2rem)] w-[min(calc(100vw-2rem),440px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-hairline bg-surface-card p-6 shadow-[0_24px_64px_-24px_rgba(38,37,30,0.45)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:p-7">
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-md transition-colors",
                reserved ? "bg-success/10 text-success" : "bg-primary/10 text-primary"
              )}
            >
              {reserved ? (
                <CheckIcon size={18} weight="bold" />
              ) : (
                <VideoCameraIcon size={18} weight="bold" />
              )}
            </span>
            <div className="min-w-0">
              <Dialog.Title className="text-lg leading-tight tracking-[-0.01em] text-ink">
                {reserved ? t("Time reserved") : t("Book a 20-min intro")}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm leading-[1.5] text-body">
                {reserved
                  ? t("Here is your meeting link. Send it to me on WhatsApp to confirm.")
                  : t(
                      "Pick a time. You'll get a meeting link and send it to me on WhatsApp to confirm."
                    )}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={t("Close")}
              className="-mt-1 -mr-1 ml-auto flex size-8 shrink-0 items-center justify-center rounded-md text-muted-ink transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
            >
              <XIcon size={16} weight="bold" aria-hidden />
            </Dialog.Close>
          </div>

          {reserved ? (
            <>
              <p className="mt-6 font-mono text-[11px] leading-[1.7] tracking-[0.02em] text-muted-ink">
                {t("Your time")}: <span className="text-ink">{yours}</span>
                <br />
                {t("Lima time")}: <span className="text-ink">{mine}</span>
              </p>

              <div className="mt-4 rounded-lg border border-hairline bg-canvas px-3.5 py-3">
                <div className="eyebrow text-muted-ink">{t("Meeting link")}</div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink">
                    {meetingUrl.replace(/^https?:\/\//, "")}
                  </span>
                  <button
                    type="button"
                    onClick={copy}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-surface-card px-2.5 py-1 font-mono text-[11px] text-ink transition-colors hover:border-hairline-strong focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    {copied ? (
                      <CheckIcon size={12} weight="bold" aria-hidden />
                    ) : (
                      <CopyIcon size={12} weight="bold" aria-hidden />
                    )}
                    {copied ? t("Copied") : t("Copy")}
                  </button>
                </div>
              </div>

              <Button
                asChild
                className="mt-5 h-11 w-full rounded-md bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-active"
              >
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                  {t("Send on WhatsApp")}
                  <ArrowUpRightIcon size={14} weight="bold" />
                </a>
              </Button>
              <p className="mt-3 text-center text-[12px] leading-[1.5] text-muted-ink">
                {t("WhatsApp opens with the message ready. Nothing is sent until you press send.")}
              </p>
            </>
          ) : (
            <>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <label className="col-span-2 flex flex-col gap-1.5">
                  <span className="eyebrow text-muted-ink">{t("Name")}</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    maxLength={80}
                    placeholder={t("Your name")}
                    className={FIELD}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="eyebrow text-muted-ink">{t("Day")}</span>
                  <input
                    type="date"
                    value={day}
                    min={minDay}
                    onChange={(event) => pick(event.target.value, time)}
                    className={FIELD}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="eyebrow text-muted-ink">{t("Time")}</span>
                  <input
                    type="time"
                    value={time}
                    step={SLOT_MINUTES * 60}
                    onChange={(event) => pick(day, event.target.value)}
                    className={FIELD}
                  />
                </label>
              </div>

              <p
                aria-live="polite"
                className={cn(
                  "mt-3 min-h-14 font-mono text-[11px] leading-[1.6] tracking-[0.02em]",
                  valid ? "text-muted-ink" : "text-primary"
                )}
              >
                {valid ? (
                  <>
                    {t("Your time")}: <span className="text-ink">{yours}</span>
                    <br />
                    {t("Lima time")}: <span className="text-ink">{mine}</span>
                  </>
                ) : (
                  t("Choose a day and time in the future.")
                )}
                {notice ? (
                  <>
                    <br />
                    <span className="text-primary">{t(NOTICE_TEXT[notice])}</span>
                  </>
                ) : null}
              </p>
              <p className="mt-1 font-mono text-[11px] leading-[1.6] tracking-[0.02em] text-muted-ink">
                {t("Hours")}: {STUDIO_HOURS.open}–{STUDIO_HOURS.close} ·{" "}
                {t("Lima time")}
              </p>

              <Button
                type="button"
                disabled={!valid || busy}
                onClick={() => void reserveTime()}
                className="mt-5 h-11 w-full rounded-md bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-active"
              >
                {busy ? t("Reserving…") : t("Reserve this time")}
              </Button>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
