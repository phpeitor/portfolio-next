"use client"

import * as React from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { AlertDialog, Dialog, DropdownMenu } from "radix-ui"
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CalendarBlankIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ChatCircleTextIcon,
  CheckIcon,
  CopyIcon,
  DotsThreeIcon,
  EnvelopeSimpleIcon,
  MagnifyingGlassIcon,
  ProhibitIcon,
  SignOutIcon,
  VideoCameraIcon,
  WhatsappLogoIcon,
  XIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import {
  IntroAdminCalendar,
  addDays,
  type DayRange,
} from "@/components/intro-admin-calendar"
import { IntroAdminGate } from "@/components/intro-admin-gate"
import { IntroAdminStats } from "@/components/intro-admin-stats"
import { useLanguage } from "@/components/language-provider"
import {
  INTRO_MINUTES,
  MEETING_BASE_URL,
  SITE_URL,
  STUDIO_HOURS,
  STUDIO_TIMEZONE,
} from "@/lib/content"
import { INTL_LOCALES } from "@/lib/i18n"
import { contactHref, isEmail } from "@/lib/intro-contact"
import {
  SLOT_MINUTES,
  inStudioHours,
  isFree,
  nearestFree,
  parsePick,
  toDateInput,
  toTimeInput,
} from "@/lib/intro-rules"
import type { IntroBooking, IntroStatus } from "@/lib/intro-store"
import type { SiteStats } from "@/lib/site-stats"
import { markOwner } from "@/lib/track"
import { cn } from "@/lib/utils"

/*
 * Administration of intro reservations (/admin/intro).
 *
 * No accounts: the view asks for the admin token and sends it with every
 * request (app/api/intro/admin). It is kept for the tab's lifetime only
 * (sessionStorage), and "Lock" forgets it.
 *
 * Once in, the administrator sees the next call and the reservations grouped
 * by day in the studio's timezone. The list is searched by date (calendar) and
 * by name, filtered by status and paged; all of that happens in the browser,
 * over the full list the API returns. Each reservation can be confirmed,
 * rescheduled, cancelled or reopened, with a ready-made message to copy for
 * the visitor.
 */

const TOKEN_KEY = "intro-admin-token"
const MINUTE = 60_000

const PAGE_SIZE = 8
/** Shortest time the skeletons stay up, so they never flash. */
const SKELETON_MS = 650

type Filter =
  "upcoming" | "pending" | "confirmed" | "past" | "cancelled" | "all"
const FILTERS: { id: Filter; label: string }[] = [
  { id: "upcoming", label: "Upcoming" },
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "past", label: "Past" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
]

const STATUS_LABEL: Record<IntroStatus, string> = {
  // Lower-case keys: one reservation's status, as opposed to the plural
  // filter names ("Pending", "Confirmed"…). Shown in capitals by CSS.
  pending: "pending",
  confirmed: "confirmed",
  cancelled: "cancelled",
}
const STATUS_STYLE: Record<IntroStatus, string> = {
  pending: "bg-primary/10 text-primary-active",
  confirmed: "bg-success/12 text-success",
  cancelled: "bg-ink/6 text-body",
}

const statusOf = (booking: IntroBooking): IntroStatus =>
  booking.status ?? "pending"
const startOf = (booking: IntroBooking): number => Date.parse(booking.start)
const endOf = (booking: IntroBooking): number =>
  startOf(booking) + INTRO_MINUTES * MINUTE

type GateError = "unauthorized" | "rate-limited" | "not-configured" | "network"
const GATE_ERROR: Record<GateError, string> = {
  unauthorized: "That token is not valid.",
  "rate-limited": "Too many attempts. Try again in a few minutes.",
  "not-configured": "The admin token is not set on the server.",
  network: "Couldn't reach the server. Try again.",
}

/** The device's clock, read from handlers and timers (never during render). */
const clock = (): number => new Date().getTime()

type Listing = { bookings: IntroBooking[]; visits: SiteStats | null }
type Loaded = Listing | { error: GateError }

/** Fetch the list with a token; says why when it is refused. */
async function fetchBookings(token: string): Promise<Loaded> {
  try {
    const response = await fetch("/api/intro/admin", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
    if (response.status === 401) return { error: "unauthorized" }
    if (response.status === 429) return { error: "rate-limited" }
    if (response.status === 503) return { error: "not-configured" }
    if (!response.ok) return { error: "network" }
    return (await response.json()) as Listing
  } catch {
    return { error: "network" }
  }
}

/** Case- and accent-insensitive, so "jose" finds "José". */
const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

/** Page numbers to show: first, last and the neighbours; 0 is a gap. */
function pageList(page: number, pages: number): number[] {
  const list: number[] = []
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 1) list.push(n)
    else if (list[list.length - 1] !== 0) list.push(0)
  }
  return list
}

const CHIP =
  "flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-hairline-strong bg-surface-card px-3 text-[13px] text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50"
const MENU_ITEM =
  "flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[13px] text-ink outline-none data-[highlighted]:bg-canvas"
const FIELD =
  "h-10 w-full rounded-md border border-hairline-strong bg-canvas px-3 text-sm text-ink outline-none transition-colors placeholder:text-muted-soft focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20"
const OVERLAY =
  "fixed inset-0 z-[60] bg-overlay-ink/40 backdrop-blur-[3px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
const PANEL =
  "fixed top-1/2 left-1/2 z-[61] max-h-[calc(100svh-2rem)] w-[min(calc(100vw-2rem),420px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-hairline bg-surface-card p-6 shadow-[0_24px_64px_-24px_rgba(38,37,30,0.45)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"

export function IntroAdmin(): React.ReactElement {
  const { t, language } = useLanguage()
  const locale = INTL_LOCALES[language]

  const [token, setToken] = React.useState<string | null>(null)
  const [restored, setRestored] = React.useState(false)
  const [gateError, setGateError] = React.useState<GateError | null>(null)
  const [checking, setChecking] = React.useState(false)

  const [bookings, setBookings] = React.useState<IntroBooking[]>([])
  const [visits, setVisits] = React.useState<SiteStats | null>(null)
  const [nowMs, setNowMs] = React.useState(0)
  const [filter, setFilter] = React.useState<Filter>("upcoming")
  const [range, setRange] = React.useState<DayRange | null>(null)
  const [query, setQuery] = React.useState("")
  const [page, setPage] = React.useState(1)
  // Small screens only: the calendar opens on demand.
  const [calendarOpen, setCalendarOpen] = React.useState(false)
  const [refreshing, setRefreshing] = React.useState(false)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [toast, setToast] = React.useState<{
    text: string
    bad?: boolean
  } | null>(null)
  const [moving, setMoving] = React.useState<IntroBooking | null>(null)
  const [cancelling, setCancelling] = React.useState<IntroBooking | null>(null)

  const say = React.useCallback((text: string, bad = false): void => {
    setToast({ text, bad })
  }, [])
  React.useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(id)
  }, [toast])

  const show = React.useCallback((listing: Listing): void => {
    setBookings(listing.bookings)
    setVisits(listing.visits)
    setNowMs(clock())
    markOwner()
  }, [])

  // Load the list with a token. Resolves to the reason when it is refused.
  const load = React.useCallback(
    async (withToken: string): Promise<GateError | null> => {
      const result = await fetchBookings(withToken)
      if ("error" in result) return result.error
      show(result)
      return null
    },
    [show]
  )

  const lock = React.useCallback((reason: GateError | null = null): void => {
    window.sessionStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setBookings([])
    setVisits(null)
    setGateError(reason)
  }, [])

  // A token kept from earlier in this tab: try it once.
  React.useEffect(() => {
    const kept = window.sessionStorage.getItem(TOKEN_KEY)
    if (!kept) {
      // Nothing to restore; deferred a frame so it isn't a synchronous set.
      const raf = requestAnimationFrame(() => setRestored(true))
      return () => cancelAnimationFrame(raf)
    }
    let cancelled = false
    void fetchBookings(kept).then((result) => {
      if (cancelled) return
      if ("error" in result) window.sessionStorage.removeItem(TOKEN_KEY)
      else {
        show(result)
        setToken(kept)
      }
      setRestored(true)
    })
    return () => {
      cancelled = true
    }
  }, [show])

  const unlock = async (candidate: string): Promise<void> => {
    if (!candidate || checking) return
    setChecking(true)
    setGateError(null)
    const error = await load(candidate)
    setChecking(false)
    if (error) {
      setGateError(error)
      return
    }
    window.sessionStorage.setItem(TOKEN_KEY, candidate)
    setToken(candidate)
  }

  // Asked for with the button, the data turns into skeletons until it is back
  // (long enough to be seen). The background poll swaps it in silently.
  const refresh = React.useCallback(
    async (manual: boolean): Promise<void> => {
      if (!token) return
      if (manual) setRefreshing(true)
      const [error] = await Promise.all([
        load(token),
        manual
          ? new Promise((done) => window.setTimeout(done, SKELETON_MS))
          : undefined,
      ])
      if (manual) setRefreshing(false)
      if (error === "unauthorized" || error === "not-configured") lock(error)
      else if (error) say(t(GATE_ERROR[error]), true)
      else if (manual) say(t("List updated."))
    },
    [token, load, lock, say, t]
  )

  // Keep the clock and the list fresh while the view is open.
  React.useEffect(() => {
    if (!token) return
    const tick = window.setInterval(() => setNowMs(clock()), 30_000)
    const poll = window.setInterval(() => void refresh(false), 60_000)
    return () => {
      window.clearInterval(tick)
      window.clearInterval(poll)
    }
  }, [token, refresh])

  /** Apply a change. Resolves to the server's suggestion when it's refused. */
  const change = async (
    booking: IntroBooking,
    action: "confirm" | "cancel" | "reopen" | "reschedule",
    startMs?: number
  ): Promise<
    { ok: true } | { ok: false; suggestion?: number; reason?: string }
  > => {
    if (!token) return { ok: false }
    setBusyId(booking.id)
    try {
      const response = await fetch("/api/intro/admin", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: booking.id,
          action,
          start:
            startMs === undefined ? undefined : new Date(startMs).toISOString(),
        }),
      })
      if (response.status === 401) {
        lock("unauthorized")
        return { ok: false }
      }
      if (response.status === 409) {
        const data = (await response.json()) as {
          reason?: string
          suggestion?: string
        }
        return {
          ok: false,
          reason: data.reason,
          suggestion: data.suggestion ? Date.parse(data.suggestion) : undefined,
        }
      }
      if (!response.ok) {
        say(t("Couldn't save the change. Try again."), true)
        return { ok: false }
      }
      const data = (await response.json()) as { booking: IntroBooking }
      setBookings((list) =>
        list.map((item) => (item.id === data.booking.id ? data.booking : item))
      )
      setNowMs(clock())
      return { ok: true }
    } catch {
      say(t("Couldn't save the change. Try again."), true)
      return { ok: false }
    } finally {
      setBusyId(null)
    }
  }

  const act = async (
    booking: IntroBooking,
    action: "confirm" | "cancel" | "reopen"
  ): Promise<void> => {
    const result = await change(booking, action)
    if (result.ok) {
      say(
        t(
          action === "confirm"
            ? "Reservation confirmed."
            : action === "cancel"
              ? "Reservation cancelled. Its time is free again."
              : "Reservation reopened."
        )
      )
    } else if (result.reason) {
      say(t("That time is no longer free. Reschedule it instead."), true)
    }
  }

  // --- Formatting, always in the studio's timezone ---------------------------
  const fmt = React.useMemo(
    () => ({
      time: new Intl.DateTimeFormat(locale, {
        timeZone: STUDIO_TIMEZONE,
        hour: "2-digit",
        minute: "2-digit",
      }),
      day: new Intl.DateTimeFormat(locale, {
        timeZone: STUDIO_TIMEZONE,
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
      dayKey: new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIMEZONE }),
      short: new Intl.DateTimeFormat(locale, {
        timeZone: STUDIO_TIMEZONE,
        day: "numeric",
        month: "short",
      }),
      full: new Intl.DateTimeFormat(locale, {
        timeZone: STUDIO_TIMEZONE,
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      relative: new Intl.RelativeTimeFormat(locale, { numeric: "auto" }),
    }),
    [locale]
  )

  const relative = (ms: number): string => {
    const diff = ms - nowMs
    const minutes = Math.round(diff / MINUTE)
    if (Math.abs(minutes) < 60) return fmt.relative.format(minutes, "minute")
    // Same day: hours. Otherwise calendar days, so "tomorrow" means tomorrow.
    const dayNumber = (at: number): number =>
      Date.parse(fmt.dayKey.format(new Date(at))) / 86_400_000
    const days = dayNumber(ms) - dayNumber(nowMs)
    if (days === 0) {
      return fmt.relative.format(Math.round(minutes / 60), "hour")
    }
    return fmt.relative.format(days, "day")
  }

  /** A message the administrator can paste to the visitor. */
  const messageFor = (booking: IntroBooking): string => {
    const when = `${fmt.full.format(new Date(startOf(booking)))} (${t("Lima time")})`
    const link = `${MEETING_BASE_URL}/${booking.room}`
    const hello = booking.name ? `${t("Hi")} ${booking.name}!` : `${t("Hi")}!`
    const status = statusOf(booking)
    if (status === "confirmed") {
      return `${hello} ${t("Your 20-min intro is confirmed for")} ${when}.\n${t("Meeting link")}: ${link}`
    }
    if (status === "cancelled") {
      return `${hello} ${t("I have to cancel our 20-min intro of")} ${when}. ${t("Sorry for the trouble. You can pick a new time here:")} ${SITE_URL}/#contact`
    }
    return `${hello} ${t("I'd like to propose this time for our 20-min intro:")} ${when}.\n${t("Meeting link")}: ${link}\n${t("Does it work for you?")}`
  }

  const copyText = (text: string, done: string): void => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => say(done))
      .catch(() => say(t("Couldn't copy."), true))
  }

  // --- Derived lists -----------------------------------------------------------
  const dayOf = (booking: IntroBooking): string =>
    fmt.dayKey.format(new Date(startOf(booking)))
  const todayKey = nowMs ? fmt.dayKey.format(new Date(nowMs)) : ""
  const live = bookings
    .filter((b) => statusOf(b) !== "cancelled" && endOf(b) > nowMs)
    .sort((a, b) => startOf(a) - startOf(b))
  const nextCall = live[0]
  const weekEnd = todayKey ? addDays(todayKey, 6) : ""

  const matches = (booking: IntroBooking, id: Filter): boolean => {
    const status = statusOf(booking)
    if (id === "all") return true
    if (id === "cancelled") return status === "cancelled"
    if (status === "cancelled") return false
    const over = endOf(booking) <= nowMs
    if (id === "past") return over
    return !over && (id === "upcoming" || status === id)
  }

  // Date and name narrow the list first; the status tabs count what's left.
  const needle = fold(query.trim())
  const found = bookings.filter((b) => {
    if (range) {
      const key = dayOf(b)
      if (key < range.from || key > range.to) return false
    }
    return (
      !needle ||
      fold(b.name).includes(needle) ||
      fold(b.contact ?? "").includes(needle) ||
      b.room.includes(needle)
    )
  })
  const newestFirst =
    filter === "past" || filter === "cancelled" || (filter === "all" && !range)
  const shown = found
    .filter((b) => matches(b, filter))
    .sort((a, b) =>
      newestFirst ? startOf(b) - startOf(a) : startOf(a) - startOf(b)
    )

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  // The list can shrink under the current page (a cancel, a refresh).
  const current = Math.min(page, pages)
  const first = (current - 1) * PAGE_SIZE
  const visible = shown.slice(first, first + PAGE_SIZE)

  const groups: { key: string; label: string; items: IntroBooking[] }[] = []
  for (const booking of visible) {
    const key = dayOf(booking)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(booking)
    else {
      groups.push({
        key,
        label: fmt.day.format(new Date(startOf(booking))),
        items: [booking],
      })
    }
  }

  const pendingDays = [
    ...new Set(live.filter((b) => statusOf(b) === "pending").map(dayOf)),
  ]
  const otherDays = [...new Set(bookings.map(dayOf))].filter(
    (key) => !pendingDays.includes(key)
  )

  // A date or name search looks at every status, not only what's ahead.
  const searchDates = (next: DayRange | null): void => {
    setRange(next)
    setPage(1)
    if (next && filter === "upcoming") setFilter("all")
    if (!next && !query && filter === "all") setFilter("upcoming")
  }
  const searchText = (next: string): void => {
    setQuery(next)
    setPage(1)
    if (next && filter === "upcoming") setFilter("all")
    if (!next && !range && filter === "all") setFilter("upcoming")
  }
  const clearSearch = (): void => {
    setRange(null)
    setQuery("")
    setPage(1)
    setFilter("upcoming")
  }
  const searching = !!range || !!needle

  // Noon UTC falls on the same calendar day in the studio's timezone.
  const dayLabel = (key: string): string =>
    fmt.short.format(new Date(`${key}T12:00:00Z`))
  const rangeLabel = range
    ? range.from === range.to
      ? dayLabel(range.from)
      : `${dayLabel(range.from)} – ${dayLabel(range.to)}`
    : ""

  // --- Gate ----------------------------------------------------------------------
  if (!token) {
    if (!restored) return <main className="min-h-svh bg-canvas" />
    return (
      <IntroAdminGate
        error={gateError ? t(GATE_ERROR[gateError]) : ""}
        checking={checking}
        onSubmit={(value) => void unlock(value)}
      />
    )
  }

  // --- Dashboard -------------------------------------------------------------------
  const stats: { label: string; value: number; tone?: string }[] = [
    { label: "Today", value: live.filter((b) => dayOf(b) === todayKey).length },
    {
      label: "Next 7 days",
      value: live.filter((b) => dayOf(b) <= weekEnd).length,
    },
    {
      label: "To confirm",
      value: live.filter((b) => statusOf(b) === "pending").length,
      tone: "text-primary",
    },
  ]
  const nextIsOn = !!nextCall && startOf(nextCall) <= nowMs

  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.38, ease: "easeOut" }}
    >
      <main className="min-h-svh bg-canvas">
        <div className="mx-auto w-full max-w-[1240px] px-5 py-6 sm:px-8 sm:py-10">
          {/* Top bar */}
          <div className="flex items-center gap-3">
            <h1 className="min-w-0 truncate text-2xl tracking-[-0.025em] text-ink sm:text-[2rem]">
              {t("Intro calls")}
            </h1>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refresh(true)}
                disabled={refreshing}
                aria-label={t("Refresh")}
                className={CHIP}
              >
                <ArrowClockwiseIcon
                  size={15}
                  aria-hidden
                  className={cn(refreshing && "animate-spin")}
                />
                <span className="max-sm:hidden">{t("Refresh")}</span>
              </button>
              <button
                type="button"
                onClick={() => lock()}
                aria-label={t("Lock")}
                className={CHIP}
              >
                <SignOutIcon size={15} aria-hidden />
                <span className="max-sm:hidden">{t("Lock")}</span>
              </button>
            </div>
          </div>

          {/* Next call + what's on the plate */}
          <section
            data-loading={refreshing}
            inert={refreshing}
            className="mt-6 grid overflow-hidden rounded-2xl bg-ink text-canvas [--skeleton-sheen:rgba(247,247,244,0.26)] [--skeleton:rgba(247,247,244,0.14)] lg:grid-cols-[1fr_auto]"
          >
            <div className="flex flex-wrap items-end gap-x-8 gap-y-5 p-6 sm:p-8">
              <div className="min-w-0 flex-1 basis-[260px]">
                <p className="text-sm text-canvas/70">
                  {nextIsOn ? t("Happening now") : t("Next call")}
                </p>
                {nextCall ? (
                  <>
                    <p
                      data-sk
                      className="mt-2 w-fit text-[clamp(1.9rem,4vw,3rem)] leading-[1.05] tracking-[-0.035em] text-balance"
                    >
                      {nextCall.name || t("No name")}
                    </p>
                    <p
                      data-sk
                      className="mt-3 w-fit text-[15px] text-canvas/80"
                    >
                      <span className="first-letter:uppercase">
                        {fmt.full.format(new Date(startOf(nextCall)))}
                      </span>{" "}
                      ·{" "}
                      <span className="text-[#ff9a66]">
                        {relative(startOf(nextCall))}
                      </span>
                    </p>
                  </>
                ) : (
                  <p
                    data-sk
                    className="mt-2 w-fit text-[clamp(1.5rem,3vw,2.25rem)] leading-[1.1] tracking-[-0.03em]"
                  >
                    {t("No calls ahead")}
                  </p>
                )}
              </div>
              {nextCall ? (
                <div className="flex flex-wrap gap-2">
                  {statusOf(nextCall) === "pending" ? (
                    <button
                      type="button"
                      disabled={busyId === nextCall.id}
                      onClick={() => void act(nextCall, "confirm")}
                      className="flex h-11 items-center gap-2 rounded-lg border border-canvas/30 px-4 text-sm font-medium transition-colors hover:border-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-canvas disabled:opacity-50"
                    >
                      <CheckIcon size={15} weight="bold" aria-hidden />
                      {t("Confirm")}
                    </button>
                  ) : null}
                  <a
                    href={`${MEETING_BASE_URL}/${nextCall.room}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-canvas"
                  >
                    <VideoCameraIcon size={16} weight="bold" aria-hidden />
                    {t("Join the call")}
                  </a>
                </div>
              ) : null}
            </div>
            <dl className="grid grid-cols-3 border-t border-canvas/15 lg:border-t-0 lg:border-l">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="flex flex-col gap-2 border-canvas/15 px-4 py-5 not-first:border-l sm:px-6 lg:min-w-[124px] lg:justify-end lg:py-8"
                >
                  <dt className="text-[13px] leading-tight text-canvas/70">
                    {t(stat.label)}
                  </dt>
                  <dd
                    data-sk
                    className={cn(
                      "order-first w-fit min-w-9 text-[2.25rem] leading-none tracking-[-0.03em] tabular-nums",
                      stat.tone && stat.value > 0 && stat.tone
                    )}
                  >
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="mt-8 grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10">
            {/* Date search */}
            <aside className="lg:sticky lg:top-8">
              <button
                type="button"
                aria-expanded={calendarOpen}
                aria-controls="admin-calendar"
                onClick={() => setCalendarOpen((value) => !value)}
                className={cn(CHIP, "h-11 w-full justify-start lg:hidden")}
              >
                <CalendarBlankIcon size={16} aria-hidden />
                {rangeLabel || t("Search by date")}
                <CaretRightIcon
                  size={13}
                  weight="bold"
                  aria-hidden
                  className={cn(
                    "ml-auto transition-transform",
                    calendarOpen && "rotate-90"
                  )}
                />
              </button>
              <div
                id="admin-calendar"
                className={cn(
                  "max-lg:mt-2 lg:block",
                  !calendarOpen && "max-lg:hidden"
                )}
              >
                <div className="rounded-xl border border-hairline bg-surface-card p-4">
                  <IntroAdminCalendar
                    today={todayKey}
                    range={range}
                    onChange={searchDates}
                    pendingDays={pendingDays}
                    otherDays={otherDays}
                  />
                </div>
                <p className="mt-3 px-1 text-[13px] leading-[1.5] text-body">
                  {t(
                    "Pick a day, or a first and last day. Orange marks calls to confirm."
                  )}
                </p>
              </div>
            </aside>

            <div className="min-w-0">
              {/* Name search + status */}
              <div className="flex h-11 items-center gap-2.5 rounded-lg border border-hairline-strong bg-surface-card pr-1.5 pl-3.5 transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15">
                <MagnifyingGlassIcon
                  size={16}
                  className="shrink-0 text-muted-ink"
                  aria-hidden
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => searchText(event.target.value)}
                  aria-label={t("Search by name, contact or link")}
                  placeholder={t("Search by name, contact or link")}
                  className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted-ink [&::-webkit-search-cancel-button]:hidden"
                />
                {range ? (
                  <button
                    type="button"
                    onClick={() => searchDates(null)}
                    aria-label={`${t("Clear dates")}: ${rangeLabel}`}
                    className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-ink px-2.5 text-[13px] text-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {rangeLabel}
                    <XIcon size={11} weight="bold" aria-hidden />
                  </button>
                ) : null}
              </div>

              <div className="mt-4 flex [scrollbar-width:none] gap-5 overflow-x-auto border-b border-hairline">
                {FILTERS.map((item) => {
                  const active = item.id === filter
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setFilter(item.id)
                        setPage(1)
                      }}
                      className={cn(
                        "relative flex h-10 shrink-0 items-center gap-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                        active ? "text-ink" : "text-body hover:text-ink"
                      )}
                    >
                      {t(item.label)}
                      <span className="text-[13px] text-muted-ink tabular-nums">
                        {found.filter((b) => matches(b, item.id)).length}
                      </span>
                      {active ? (
                        <motion.span
                          layoutId="admin-filter"
                          className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
                        />
                      ) : null}
                    </button>
                  )
                })}
              </div>

              {/* List */}
              <div
                data-loading={refreshing}
                inert={refreshing}
                aria-busy={refreshing}
              >
                {groups.length === 0 ? (
                  <div className="flex flex-col items-center px-6 py-16 text-center">
                    <CalendarBlankIcon
                      size={32}
                      className="text-muted-ink"
                      aria-hidden
                    />
                    <p
                      data-sk
                      className="mt-4 text-lg tracking-[-0.01em] text-ink"
                    >
                      {searching
                        ? t("No reservations match your search")
                        : t("Nothing here.")}
                    </p>
                    <p
                      data-sk
                      className="mt-1.5 max-w-[44ch] text-sm leading-[1.5] text-body"
                    >
                      {searching
                        ? t(
                            "Try other dates, another name or a different status."
                          )
                        : t(
                            "Reservations made from the site will show up in this list."
                          )}
                    </p>
                    {searching ? (
                      <button
                        type="button"
                        onClick={clearSearch}
                        className={cn(CHIP, "mt-5")}
                      >
                        {t("Clear search")}
                      </button>
                    ) : null}
                  </div>
                ) : (
                  groups.map((group) => (
                    <section key={group.key} className="mt-6">
                      <h2 className="flex items-center gap-2 text-[15px] font-medium text-ink">
                        <span data-sk className="first-letter:uppercase">
                          {group.label}
                        </span>
                        {group.key === todayKey ? (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary-active">
                            {t("Today")}
                          </span>
                        ) : null}
                      </h2>
                      <ul className="mt-2.5 overflow-hidden rounded-xl border border-hairline bg-surface-card">
                        <AnimatePresence initial={false} mode="popLayout">
                          {group.items.map((booking) => {
                            const status = statusOf(booking)
                            const start = startOf(booking)
                            const over = endOf(booking) <= nowMs
                            const busy = busyId === booking.id
                            const link = `${MEETING_BASE_URL}/${booking.room}`
                            const faded = status === "cancelled" || over
                            return (
                              <motion.li
                                key={booking.id}
                                layout="position"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: busy ? 0.5 : 1 }}
                                exit={{ opacity: 0 }}
                                className="flex flex-wrap items-center gap-x-5 gap-y-3 border-hairline px-4 py-4 not-first:border-t sm:px-5"
                              >
                                <time
                                  data-sk
                                  dateTime={booking.start}
                                  className={cn(
                                    "w-[68px] shrink-0 text-[1.5rem] leading-none tracking-[-0.03em] tabular-nums",
                                    faded ? "text-muted-ink" : "text-ink",
                                    status === "cancelled" &&
                                      "line-through decoration-1"
                                  )}
                                >
                                  {fmt.time.format(new Date(start))}
                                </time>

                                <div className="min-w-0 flex-1 basis-[180px]">
                                  <div className="flex items-center gap-2">
                                    <span
                                      data-sk
                                      className="truncate text-[15px] font-medium text-ink"
                                    >
                                      {booking.name || t("No name")}
                                    </span>
                                    <span
                                      data-sk
                                      className={cn(
                                        "shrink-0 rounded-full px-2 py-0.5 text-xs first-letter:uppercase",
                                        STATUS_STYLE[status]
                                      )}
                                    >
                                      {t(STATUS_LABEL[status])}
                                    </span>
                                  </div>
                                  <p
                                    data-sk
                                    className="mt-1 w-fit text-[13px] text-body"
                                  >
                                    {relative(start)} · {INTRO_MINUTES} min
                                  </p>
                                  {booking.contact ? (
                                    <a
                                      data-sk
                                      href={contactHref(
                                        booking.contact,
                                        t("20-min intro"),
                                        messageFor(booking)
                                      )}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`${t(isEmail(booking.contact) ? "Write by email" : "Write on WhatsApp")}: ${booking.contact}`}
                                      className="mt-1.5 flex w-fit max-w-full items-center gap-1.5 text-[13px] text-ink underline decoration-hairline-strong underline-offset-4 transition-colors hover:decoration-ink focus-visible:outline-2 focus-visible:outline-primary"
                                    >
                                      {isEmail(booking.contact) ? (
                                        <EnvelopeSimpleIcon size={15} className="shrink-0" aria-hidden />
                                      ) : (
                                        <WhatsappLogoIcon size={15} className="shrink-0 text-success" aria-hidden />
                                      )}
                                      <span className="truncate">{booking.contact}</span>
                                    </a>
                                  ) : null}
                                </div>

                                <div className="flex items-center gap-2 max-sm:w-full">
                                  {status === "cancelled" ? (
                                    <button
                                      type="button"
                                      disabled={busy || over}
                                      onClick={() =>
                                        void act(booking, "reopen")
                                      }
                                      className={cn(CHIP, "max-sm:flex-1")}
                                    >
                                      <ArrowCounterClockwiseIcon
                                        size={14}
                                        aria-hidden
                                      />
                                      {t("Reopen")}
                                    </button>
                                  ) : (
                                    <>
                                      {over ? null : status === "pending" ? (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void act(booking, "confirm")
                                          }
                                          className={cn(
                                            CHIP,
                                            "border-success bg-success text-white hover:border-success hover:opacity-90 max-sm:flex-1"
                                          )}
                                        >
                                          <CheckIcon
                                            size={14}
                                            weight="bold"
                                            aria-hidden
                                          />
                                          {t("Confirm")}
                                        </button>
                                      ) : (
                                        <a
                                          href={link}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className={cn(CHIP, "max-sm:flex-1")}
                                        >
                                          <VideoCameraIcon
                                            size={14}
                                            aria-hidden
                                          />
                                          {t("Join")}
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => setMoving(booking)}
                                        className={cn(CHIP, "max-sm:flex-1")}
                                      >
                                        <CalendarBlankIcon
                                          size={14}
                                          aria-hidden
                                        />
                                        {t("Reschedule")}
                                      </button>
                                    </>
                                  )}

                                  <DropdownMenu.Root>
                                    <DropdownMenu.Trigger
                                      aria-label={`${t("More actions")}: ${booking.name || t("No name")}`}
                                      className={cn(
                                        CHIP,
                                        "w-9 px-0 data-[state=open]:border-ink"
                                      )}
                                    >
                                      <DotsThreeIcon
                                        size={18}
                                        weight="bold"
                                        aria-hidden
                                      />
                                    </DropdownMenu.Trigger>
                                    <DropdownMenu.Portal>
                                      <DropdownMenu.Content
                                        align="end"
                                        sideOffset={6}
                                        className="z-50 min-w-[210px] rounded-lg border border-hairline bg-surface-card p-1 shadow-[0_16px_40px_-16px_rgba(38,37,30,0.4)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
                                      >
                                        <DropdownMenu.Item
                                          onSelect={() =>
                                            copyText(
                                              messageFor(booking),
                                              t("Message copied.")
                                            )
                                          }
                                          className={MENU_ITEM}
                                        >
                                          <ChatCircleTextIcon
                                            size={15}
                                            aria-hidden
                                          />
                                          {t("Copy message")}
                                        </DropdownMenu.Item>
                                        <DropdownMenu.Item
                                          onSelect={() =>
                                            copyText(link, t("Link copied."))
                                          }
                                          className={MENU_ITEM}
                                        >
                                          <CopyIcon size={15} aria-hidden />
                                          {t("Copy meeting link")}
                                        </DropdownMenu.Item>
                                        {faded ? null : (
                                          <>
                                            <DropdownMenu.Separator className="my-1 h-px bg-hairline" />
                                            <DropdownMenu.Item
                                              onSelect={() =>
                                                setCancelling(booking)
                                              }
                                              className={cn(
                                                MENU_ITEM,
                                                "text-primary-active"
                                              )}
                                            >
                                              <ProhibitIcon
                                                size={15}
                                                aria-hidden
                                              />
                                              {t("Cancel reservation")}
                                            </DropdownMenu.Item>
                                          </>
                                        )}
                                      </DropdownMenu.Content>
                                    </DropdownMenu.Portal>
                                  </DropdownMenu.Root>
                                </div>
                              </motion.li>
                            )
                          })}
                        </AnimatePresence>
                      </ul>
                    </section>
                  ))
                )}
              </div>

              {/* Pages */}
              {shown.length > 0 ? (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <p
                    aria-live="polite"
                    className="text-[13px] text-body tabular-nums"
                  >
                    {first + 1}–{first + visible.length} {t("of")}{" "}
                    {shown.length}
                  </p>
                  {pages > 1 ? (
                    <nav
                      aria-label={t("Pages")}
                      className="flex items-center gap-1"
                    >
                      <button
                        type="button"
                        disabled={current === 1}
                        onClick={() => setPage(current - 1)}
                        aria-label={t("Previous page")}
                        className={cn(CHIP, "w-9 px-0")}
                      >
                        <CaretLeftIcon size={14} weight="bold" aria-hidden />
                      </button>
                      {pageList(current, pages).map((n, i) =>
                        n === 0 ? (
                          <span
                            key={`gap-${i}`}
                            className="w-6 text-center text-sm text-muted-ink"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={n}
                            type="button"
                            aria-current={n === current ? "page" : undefined}
                            onClick={() => setPage(n)}
                            className={cn(
                              CHIP,
                              "w-9 px-0 tabular-nums",
                              n === current
                                ? "border-ink bg-ink text-canvas"
                                : "border-transparent bg-transparent"
                            )}
                          >
                            {n}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        disabled={current === pages}
                        onClick={() => setPage(current + 1)}
                        aria-label={t("Next page")}
                        className={cn(CHIP, "w-9 px-0")}
                      >
                        <CaretRightIcon size={14} weight="bold" aria-hidden />
                      </button>
                    </nav>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {visits ? (
            <IntroAdminStats
              stats={visits}
              reservedOn={bookings.map((booking) =>
                fmt.dayKey.format(new Date(booking.createdAt))
              )}
              today={todayKey}
            />
          ) : null}
        </div>

        {/* Cancel */}
        <AlertDialog.Root
          open={!!cancelling}
          onOpenChange={(next) => {
            if (!next) setCancelling(null)
          }}
        >
          <AlertDialog.Portal>
            <AlertDialog.Overlay className={OVERLAY} />
            <AlertDialog.Content className={PANEL}>
              <AlertDialog.Title className="text-lg tracking-[-0.01em] text-ink">
                {t("Cancel this reservation?")}
              </AlertDialog.Title>
              <AlertDialog.Description className="mt-2 text-sm leading-[1.55] text-body">
                {cancelling
                  ? `${cancelling.name || t("No name")} · ${fmt.full.format(new Date(startOf(cancelling)))}. `
                  : ""}
                {t(
                  "Its time becomes available again. You can reopen it later if the time is still free."
                )}
              </AlertDialog.Description>
              <div className="mt-6 flex justify-end gap-2">
                <AlertDialog.Cancel className={CHIP}>
                  {t("Keep it")}
                </AlertDialog.Cancel>
                <AlertDialog.Action
                  onClick={() => {
                    if (cancelling) void act(cancelling, "cancel")
                  }}
                  className={cn(
                    CHIP,
                    "border-primary bg-primary text-on-primary hover:border-primary hover:opacity-90"
                  )}
                >
                  <ProhibitIcon size={12} weight="bold" aria-hidden />
                  {t("Cancel reservation")}
                </AlertDialog.Action>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>

        {/* Reschedule */}
        {moving ? (
          <RescheduleDialog
            key={moving.id}
            booking={moving}
            others={live.filter((b) => b.id !== moving.id).map(startOf)}
            onClose={() => setMoving(null)}
            onMove={async (startMs) => {
              const result = await change(moving, "reschedule", startMs)
              if (result.ok) {
                say(
                  t(
                    "Reservation moved. It is pending until the visitor agrees."
                  )
                )
                setMoving(null)
                return null
              }
              return result.suggestion ?? null
            }}
          />
        ) : null}

        {/* Toast */}
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex justify-center px-4"
        >
          {toast ? (
            <div
              className={cn(
                "flex animate-in items-center gap-2 rounded-full px-4 py-2.5 text-[13px] shadow-[0_12px_32px_-12px_rgba(38,37,30,0.5)] fade-in-0 slide-in-from-bottom-2",
                toast.bad ? "bg-primary text-on-primary" : "bg-ink text-canvas"
              )}
            >
              {toast.bad ? (
                <XIcon size={13} weight="bold" aria-hidden />
              ) : (
                <CheckIcon size={13} weight="bold" aria-hidden />
              )}
              {toast.text}
            </div>
          ) : null}
        </div>
      </main>
    </MotionConfig>
  )
}

type RescheduleProps = {
  booking: IntroBooking
  /** Starts of the other live reservations (ms). */
  others: number[]
  onClose: () => void
  /** Resolves to null when moved, or to the server's suggested start. */
  onMove: (startMs: number) => Promise<number | null>
}

function RescheduleDialog({
  booking,
  others,
  onClose,
  onMove,
}: RescheduleProps): React.ReactElement {
  const { t, language } = useLanguage()
  const original = Date.parse(booking.start)

  const [day, setDay] = React.useState(() => toDateInput(original))
  const [time, setTime] = React.useState(() => toTimeInput(original))
  const [nowMs, setNowMs] = React.useState(() => clock())
  const [notice, setNotice] = React.useState<"moved" | "taken" | null>(null)
  const [saving, setSaving] = React.useState(false)

  const pick = (nextDay: string, nextTime: string): void => {
    const now = clock()
    const picked = parsePick(nextDay, nextTime)
    setNowMs(now)
    if (Number.isNaN(picked)) {
      setDay(nextDay)
      setTime(nextTime)
      setNotice(null)
      return
    }
    const at = nearestFree(picked, now, others)
    setDay(toDateInput(at))
    setTime(toTimeInput(at))
    setNotice(at !== picked ? "moved" : null)
  }

  const when = parsePick(day, time)
  const valid = isFree(when, nowMs, others)
  const changed = when !== original
  // Allowed, but worth a second look.
  const exception = valid && !inStudioHours(when)

  const format = (ms: number, timeZone?: string): string =>
    new Intl.DateTimeFormat(INTL_LOCALES[language], {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    }).format(new Date(ms))

  const save = async (): Promise<void> => {
    if (!valid || !changed || saving) return
    setSaving(true)
    const suggestion = await onMove(when)
    setSaving(false)
    if (suggestion !== null) {
      setNowMs(clock())
      setDay(toDateInput(suggestion))
      setTime(toTimeInput(suggestion))
      setNotice("taken")
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={OVERLAY} />
        <Dialog.Content className={PANEL}>
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
            >
              <CalendarBlankIcon size={18} weight="bold" />
            </span>
            <div className="min-w-0">
              <Dialog.Title className="text-lg leading-tight tracking-[-0.01em] text-ink">
                {t("Reschedule")}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm leading-[1.5] text-body">
                {booking.name || t("No name")} · {t("now on")}{" "}
                {format(original, STUDIO_TIMEZONE)}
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
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow text-muted-ink">{t("Day")}</span>
              <input
                type="date"
                value={day}
                min={toDateInput(nowMs)}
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
                {t("Your time")}:{" "}
                <span className="text-ink">{format(when)}</span>
                <br />
                {t("Lima time")}:{" "}
                <span className="text-ink">
                  {format(when, STUDIO_TIMEZONE)}
                </span>
              </>
            ) : (
              t("Choose a day and time in the future.")
            )}
            {notice ? (
              <>
                <br />
                <span className="text-primary">
                  {t(
                    notice === "taken"
                      ? "That time was just taken. Moved to the next free one."
                      : "Moved to the nearest available time."
                  )}
                </span>
              </>
            ) : null}
          </p>
          <p className="mt-1 font-mono text-[11px] leading-[1.6] tracking-[0.02em] text-muted-ink">
            {t("Hours")}: {t("Mon–Fri, no holidays")} · {STUDIO_HOURS.open}–{STUDIO_HOURS.close} ·{" "}
            {t("Lima time")}
          </p>
          <p aria-live="polite">
            {exception ? (
              <span className="mt-3 block rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-[13px] leading-[1.5] text-ink">
                {t("Outside your usual hours. You can still move it here as an exception.")}
              </span>
            ) : null}
          </p>

          <Button
            type="button"
            disabled={!valid || !changed || saving}
            onClick={() => void save()}
            className="mt-5 h-11 w-full rounded-md bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-active"
          >
            {saving ? t("Saving…") : t("Move reservation")}
          </Button>
          <p className="mt-3 text-center text-[12px] leading-[1.5] text-muted-ink">
            {t(
              "The meeting link stays the same. The reservation goes back to pending."
            )}
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
