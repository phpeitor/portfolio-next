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
import { MEETING_BASE_URL, STUDIO_TIMEZONE, WHATSAPP_URL } from "@/lib/content"
import { INTL_LOCALES } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/*
 * "Book a 20-min intro".
 *
 * Opens a small dialog where the visitor picks a day and time. A unique
 * meeting room is generated for that request, and the "send" button opens
 * WhatsApp with a ready-made message to the developer: who, when (in the
 * visitor's time and in the developer's), and the meeting link.
 *
 * There is no backend: the room is just a unique URL on MEETING_BASE_URL (any
 * address under it is a room), and the message is sent by the visitor from
 * their own WhatsApp through a wa.me link.
 */

const FIELD =
  "h-10 w-full rounded-md border border-hairline-strong bg-canvas px-3 text-sm text-ink outline-none transition-colors placeholder:text-muted-soft focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20"

/** Unique, unguessable room name, e.g. "amvsoft-intro-k3f9x2ab7q". */
function createRoom(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789"
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  const id = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")
  return `amvsoft-intro-${id}`
}

// A request must be at least this far ahead, and lands on a quarter hour.
const LEAD_MINUTES = 30
const SLOT_MINUTES = 15

/** First bookable moment after `nowMs`: lead time, rounded up to a slot. */
function earliestSlot(nowMs: number): Date {
  const slot = SLOT_MINUTES * 60_000
  return new Date(Math.ceil((nowMs + LEAD_MINUTES * 60_000) / slot) * slot)
}

/** hh:mm in the visitor's own clock. */
function toTimeInput(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, "0")
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** yyyy-mm-dd in the visitor's own calendar. */
function toDateInput(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

type Props = { className?: string }

export function BookIntro({ className }: Props): React.ReactElement {
  const { t, language } = useLanguage()
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [day, setDay] = React.useState("")
  const [time, setTime] = React.useState("10:00")
  const [room, setRoom] = React.useState("")
  // The visitor's clock (ms). Set when the dialog opens and refreshed while
  // it stays open, so the earliest bookable time never goes stale.
  const [nowMs, setNowMs] = React.useState(0)
  // True right after a pick was moved forward to the earliest bookable time.
  const [adjusted, setAdjusted] = React.useState(false)
  const [copied, setCopied] = React.useState(false)

  // Everything that depends on "now" is set when the dialog opens, never
  // during render, so server and client markup always agree.
  const onOpenChange = (next: boolean): void => {
    if (next) {
      const now = new Date()
      const tomorrow = new Date(now)
      tomorrow.setDate(now.getDate() + 1)
      // A day kept from an earlier visit to the dialog may have gone by.
      const floorDay = toDateInput(earliestSlot(now.getTime()))
      setNowMs(now.getTime())
      setAdjusted(false)
      setDay((value) =>
        value && value > floorDay ? value : toDateInput(tomorrow)
      )
      setRoom(createRoom())
      setCopied(false)
    }
    setOpen(next)
  }

  React.useEffect(() => {
    if (!open) return
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [open])

  const earliest = earliestSlot(nowMs)
  const minDay = toDateInput(earliest)
  // Only the first bookable day has a floor on the time.
  const minTime = day === minDay ? toTimeInput(earliest) : undefined

  // Accept a pick, moving it forward when it falls before the earliest slot:
  // a past day or an hour that has already gone by can't be left selected.
  const pick = (nextDay: string, nextTime: string): void => {
    const floor = earliestSlot(Date.now())
    const floorDay = toDateInput(floor)
    const floorTime = toTimeInput(floor)
    let d = nextDay
    let tm = nextTime
    let moved = false
    if (d && d < floorDay) {
      d = floorDay
      moved = true
    }
    if (d === floorDay && tm && tm < floorTime) {
      tm = floorTime
      moved = true
    }
    setNowMs(Date.now())
    setDay(d)
    setTime(tm)
    setAdjusted(moved)
  }

  const meetingUrl = room ? `${MEETING_BASE_URL}/${room}` : ""
  const when = day && time ? new Date(`${day}T${time}`) : null
  const valid =
    !!when &&
    !Number.isNaN(when.getTime()) &&
    when.getTime() >= earliest.getTime()

  const locale = INTL_LOCALES[language]
  const format = (date: Date, timeZone?: string): string =>
    new Intl.DateTimeFormat(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(date)

  const yours = when && valid ? format(when) : ""
  const mine = when && valid ? format(when, STUDIO_TIMEZONE) : ""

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
              className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
            >
              <VideoCameraIcon size={18} weight="bold" />
            </span>
            <div className="min-w-0">
              <Dialog.Title className="text-lg leading-tight tracking-[-0.01em] text-ink">
                {t("Book a 20-min intro")}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm leading-[1.5] text-body">
                {t(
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
                min={minTime}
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
                {adjusted ? (
                  <>
                    <br />
                    <span className="text-primary">
                      {t("Moved to the earliest available time.")}
                    </span>
                  </>
                ) : null}
              </>
            ) : (
              t("Choose a day and time in the future.")
            )}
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
            className={cn(
              "mt-5 h-11 w-full rounded-md bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-active",
              !valid && "pointer-events-none opacity-50"
            )}
          >
            <a
              href={valid ? whatsappHref : undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!valid}
              tabIndex={valid ? undefined : -1}
              onClick={(event) => {
                // Last check against the live clock: the dialog may have sat
                // open until the chosen time went by.
                if (!when || when.getTime() < earliestSlot(Date.now()).getTime()) {
                  event.preventDefault()
                  pick(day, time)
                  return
                }
                setOpen(false)
              }}
            >
              {t("Send on WhatsApp")}
              <ArrowUpRightIcon size={14} weight="bold" />
            </a>
          </Button>
          <p className="mt-3 text-center text-[12px] leading-[1.5] text-muted-ink">
            {t("WhatsApp opens with the message ready. Nothing is sent until you press send.")}
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
