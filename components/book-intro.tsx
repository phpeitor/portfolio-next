"use client"

import * as React from "react"
import { Dialog } from "radix-ui"
import {
  ArrowUpRightIcon,
  CalendarPlusIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CheckIcon,
  CopyIcon,
  VideoCameraIcon,
  XIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import {
  MEETING_BASE_URL,
  STUDIO_TIMEZONE,
  WHATSAPP_URL,
} from "@/lib/content"
import { INTL_LOCALES } from "@/lib/i18n"
import { googleCalendarHref, icsHref } from "@/lib/intro-calendar"
import { CONTACT_MAX, parseContact } from "@/lib/intro-contact"
import { freeSlots, isBookable, startOfDay } from "@/lib/intro-rules"
import { track } from "@/lib/track"
import { cn } from "@/lib/utils"

/*
 * "Book a 20-min intro".
 *
 * Two steps in one dialog:
 *
 *   1. The visitor leaves a WhatsApp number or email, picks a day, then one of its free times, and reserves it.
 *      The server
 *      (app/api/intro) checks the rules again, refuses a time someone else
 *      already holds, stores the reservation and creates the meeting room.
 *   2. With the time reserved, the dialog shows the meeting link, ways to add
 *      the call to a calendar, and a button that opens WhatsApp with a ready-made message to the developer.
 *
 * Only free times are offered (lib/intro-rules.ts): far enough ahead, on a
 * working day, with the whole call inside the studio's hours, and clear of the times already
 * reserved. Days and times are in the visitor's own clock. The message itself
 * is sent by the visitor from their own WhatsApp through a wa.me link.
 */

const FIELD =
  "h-10 w-full rounded-md border border-hairline-strong bg-canvas px-3 text-sm text-ink outline-none transition-colors placeholder:text-muted-soft focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20"

// No transition: the choice has to show the instant it is made.
const CHOICE =
  "rounded-md border border-hairline-strong bg-canvas text-ink outline-none hover:border-ink focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20 disabled:pointer-events-none disabled:border-transparent disabled:bg-transparent disabled:text-muted-soft aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas"

const CALENDAR_LINK =
  "flex h-10 items-center justify-center gap-1.5 rounded-md border border-hairline-strong px-3 text-[13px] text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-primary"

const PAGER =
  "flex size-8 items-center justify-center rounded-md text-ink transition-colors hover:bg-canvas focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-30"

async function fetchTaken(): Promise<number[]> {
  const response = await fetch("/api/intro", { cache: "no-store" })
  if (!response.ok) return []
  const data = (await response.json()) as { taken?: string[] }
  return (data.taken ?? []).map((value) => Date.parse(value))
}

// Days shown at once, and how many such pages can be browsed.
const PAGE_DAYS = 14
const PAGES = 4

// Parts of the day the times are grouped in, by first hour.
const DAY_PARTS = [
  { label: "Night", from: 0, to: 6 },
  { label: "Morning", from: 6, to: 12 },
  { label: "Afternoon", from: 12, to: 18 },
  { label: "Evening", from: 18, to: 24 },
] as const

// What the line under the fields is reporting, besides the two clocks.
type Notice = "moved" | "taken" | "rate" | "error" | null

const NOTICE_TEXT: Record<Exclude<Notice, null>, string> = {
  moved: "Moved to the nearest available time.",
  taken: "That time was just taken. Moved to the next free one.",
  rate: "Too many requests. Try again later.",
  error: "Couldn't reserve the time. Try again.",
}

type Props = {
  className?: string
  /** Trigger content. Defaults to the full label. */
  children?: React.ReactNode
  /** Called after the dialog closes. */
  onClosed?: () => void
}

export function BookIntro({
  className,
  children,
  onClosed,
}: Props): React.ReactElement {
  const { t, language } = useLanguage()
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [contact, setContact] = React.useState("")
  // Set when trying to reserve with a contact that can't be used.
  const [contactError, setContactError] = React.useState(false)
  const contactRef = React.useRef<HTMLInputElement>(null)
  const contactHintId = React.useId()
  // Local midnight of the chosen day, and the chosen start (ms).
  const [day, setDay] = React.useState(0)
  const [start, setStart] = React.useState<number | null>(null)
  const [page, setPage] = React.useState(0)
  const [loading, setLoading] = React.useState(false)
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

  // Show the page of days that holds `ms`, with its day chosen.
  const showDay = (ms: number, now: number): void => {
    const target = startOfDay(ms)
    setDay(target)
    for (let i = 0; i < PAGES; i++) {
      if (target < startOfDay(now, (i + 1) * PAGE_DAYS)) {
        setPage(i)
        return
      }
    }
  }

  // Everything that depends on "now" is set when the dialog opens, never
  // during render, so server and client markup always agree.
  const onOpenChange = (next: boolean): void => {
    if (next) {
      track("open", language)
      const now = Date.now()
      setNowMs(now)
      setNotice(null)
      setReserved(null)
      setContactError(false)
      setCopied(false)
      setLoading(true)
      showDay(start ?? now, now)
      // Learn which times are taken, then open on the first day with room. A
      // failure is not fatal: the server checks again when reserving.
      void fetchTaken()
        .catch(() => [])
        .then((list: number[]) => {
          setTaken(list)
          setLoading(false)
          // Keep an earlier pick if it is still free.
          if (start !== null && isBookable(start, now, list)) return
          setStart(null)
          for (let i = 0; i < PAGE_DAYS * PAGES; i++) {
            const candidate = startOfDay(now, i)
            if (freeSlots(candidate, now, list).length > 0) {
              showDay(candidate, now)
              return
            }
          }
        })
    }
    setOpen(next)
    if (!next) onClosed?.()
  }

  React.useEffect(() => {
    if (!open) return
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [open])

  const days = React.useMemo(
    () =>
      open && nowMs
        ? Array.from({ length: PAGE_DAYS }, (_, i) => {
            const ms = startOfDay(nowMs, page * PAGE_DAYS + i)
            return { ms, slots: freeSlots(ms, nowMs, taken) }
          })
        : [],
    [open, nowMs, page, taken]
  )

  const pickDay = (ms: number): void => {
    setDay(ms)
    setStart(null)
    setNotice(null)
  }

  const turnPage = (next: number): void => {
    setPage(next)
    for (let i = 0; i < PAGE_DAYS; i++) {
      const candidate = startOfDay(nowMs, next * PAGE_DAYS + i)
      if (freeSlots(candidate, nowMs, taken).length > 0) {
        pickDay(candidate)
        return
      }
    }
  }

  const valid = start !== null && isBookable(start, nowMs, taken)
  const offered = days.find((entry) => entry.ms === day)?.slots ?? []
  // The server may suggest a start between two offered ones: list it as well.
  const slots =
    valid && startOfDay(start) === day && !offered.includes(start)
      ? [...offered, start].sort((a, b) => a - b)
      : offered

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

  const dayFormat = (options: Intl.DateTimeFormatOptions) => {
    const formatter = new Intl.DateTimeFormat(locale, options)
    return (ms: number): string => formatter.format(new Date(ms))
  }
  const weekday = dayFormat({ weekday: "short" })
  const fullDay = dayFormat({ weekday: "long", day: "numeric", month: "long" })
  const month = dayFormat({ month: "short", year: "numeric" })
  const clock = dayFormat({ hour: "numeric", minute: "2-digit" })
  const months =
    days.length > 0
      ? [...new Set([month(days[0].ms), month(days[days.length - 1].ms)])].join(
          " – "
        )
      : ""

  const shown = reserved?.start ?? (valid ? start : NaN)
  const yours = Number.isNaN(shown) ? "" : format(shown)
  const mine = Number.isNaN(shown) ? "" : format(shown, STUDIO_TIMEZONE)

  const reserveTime = async (): Promise<void> => {
    if (busy || !valid || start === null) return
    if (!parseContact(contact)) {
      setContactError(true)
      contactRef.current?.focus()
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const response = await fetch("/api/intro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start: new Date(start).toISOString(),
          name: name.trim(),
          contact: contact.trim(),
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
        const now = Date.now()
        setTaken(data.taken.map((value) => Date.parse(value)))
        setNowMs(now)
        showDay(next, now)
        setStart(next)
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
          {children ?? t("Book a 20-min intro")}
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

              <div
                role="group"
                aria-label={t("Add to calendar")}
                className="mt-4 grid grid-cols-2 gap-2"
              >
                <a
                  href={googleCalendarHref(reserved.start, reserved.room)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={CALENDAR_LINK}
                >
                  <CalendarPlusIcon size={15} aria-hidden />
                  Google Calendar
                </a>
                <a
                  href={icsHref(reserved.start, reserved.room)}
                  download="intro.ics"
                  className={CALENDAR_LINK}
                >
                  <CalendarPlusIcon size={15} aria-hidden />
                  Outlook / Apple
                </a>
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
              <label className="mt-5 flex flex-col gap-1.5">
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

              <label className="mt-4 flex flex-col gap-1.5">
                <span className="eyebrow text-muted-ink">
                  {t("WhatsApp or email")}
                </span>
                <input
                  ref={contactRef}
                  type="text"
                  required
                  value={contact}
                  onChange={(event) => {
                    setContact(event.target.value)
                    setContactError(false)
                  }}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={CONTACT_MAX}
                  placeholder={t("+51 999 999 999 or you@email.com")}
                  aria-invalid={contactError}
                  aria-describedby={contactHintId}
                  className={cn(FIELD, "aria-invalid:border-primary")}
                />
                <span
                  id={contactHintId}
                  aria-live="polite"
                  className={cn(
                    "text-[12px] leading-[1.5]",
                    contactError ? "text-primary-active" : "text-muted-ink"
                  )}
                >
                  {contactError
                    ? t("Enter an email, or a number with its country code.")
                    : t("Only used to coordinate this call.")}
                </span>
              </label>

              <div role="group" aria-label={t("Day")} className="mt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="eyebrow text-muted-ink">
                    {t("Day")} · {months}
                  </span>
                  <span className="-mr-1.5 flex gap-1">
                    <button
                      type="button"
                      aria-label={t("Earlier days")}
                      disabled={page === 0 || loading}
                      onClick={() => turnPage(page - 1)}
                      className={PAGER}
                    >
                      <CaretLeftIcon size={14} weight="bold" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={t("Later days")}
                      disabled={page === PAGES - 1 || loading}
                      onClick={() => turnPage(page + 1)}
                      className={PAGER}
                    >
                      <CaretRightIcon size={14} weight="bold" aria-hidden />
                    </button>
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                  {days.map(({ ms, slots: free }) => (
                    <button
                      key={ms}
                      type="button"
                      aria-label={fullDay(ms)}
                      aria-pressed={ms === day}
                      disabled={loading || free.length === 0}
                      onClick={() => pickDay(ms)}
                      className={cn(CHOICE, "flex h-12 flex-col items-center justify-center")}
                    >
                      <span className="text-[10px] leading-none opacity-75">
                        {weekday(ms)}
                      </span>
                      <span className="mt-1 text-sm leading-none font-medium tabular-nums">
                        {new Date(ms).getDate()}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div
                role="group"
                aria-label={t("Time")}
                aria-busy={loading}
                className="mt-4 min-h-[13.5rem]"
              >
                {loading ? (
                  <div className="grid animate-pulse grid-cols-4 gap-1.5 pt-6 sm:grid-cols-5">
                    {Array.from({ length: 15 }, (_, i) => (
                      <span key={i} className="h-9 rounded-md bg-canvas-soft" />
                    ))}
                  </div>
                ) : slots.length === 0 ? (
                  <p className="pt-6 text-sm text-body">
                    {t("No free times that day. Pick another one.")}
                  </p>
                ) : (
                  DAY_PARTS.map(({ label, from, to }) => {
                    const part = slots.filter((ms) => {
                      const hour = new Date(ms).getHours()
                      return hour >= from && hour < to
                    })
                    if (part.length === 0) return null
                    return (
                      <div key={label} className="mb-3">
                        <div className="eyebrow text-muted-ink">{t(label)}</div>
                        <div className="mt-1.5 grid grid-cols-4 gap-1.5 sm:grid-cols-5">
                          {part.map((ms) => (
                            <button
                              key={ms}
                              type="button"
                              aria-pressed={ms === start}
                              onClick={() => {
                                setStart(ms)
                                setNotice(null)
                              }}
                              className={cn(CHOICE, "h-9 text-[13px] tabular-nums")}
                            >
                              {clock(ms)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Stays in view while the times scroll on short screens. */}
              <div className="sticky -bottom-6 -mx-6 mt-1 -mb-6 border-t border-hairline-soft bg-surface-card px-6 pt-3 pb-6 sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:px-7 sm:pb-7">
                <p
                  aria-live="polite"
                  className="min-h-9 font-mono text-[11px] leading-[1.6] tracking-[0.02em] text-muted-ink"
                >
                  {valid ? (
                    <>
                      {t("Your time")}: <span className="text-ink">{yours}</span>
                      <br />
                      {t("Lima time")}: <span className="text-ink">{mine}</span>
                    </>
                  ) : (
                    t("Times are shown in your local time.")
                  )}
                  {notice ? (
                    <>
                      <br />
                      <span className="text-primary">{t(NOTICE_TEXT[notice])}</span>
                    </>
                  ) : null}
                </p>
                <Button
                  type="button"
                  disabled={!valid || busy}
                  onClick={() => void reserveTime()}
                  className="mt-3 h-11 w-full rounded-md bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-active"
                >
                  {busy
                    ? t("Reserving…")
                    : valid
                      ? t("Reserve this time")
                      : t("Choose a time")}
                </Button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
