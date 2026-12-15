"use client"

import * as React from "react"
import { AlertDialog, Dialog } from "radix-ui"
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowUpRightIcon,
  CalendarBlankIcon,
  CalendarCheckIcon,
  ChatCircleTextIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  LockKeyIcon,
  ProhibitIcon,
  SignOutIcon,
  XIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import {
  INTRO_MINUTES,
  MEETING_BASE_URL,
  SITE_URL,
  STUDIO_HOURS,
  STUDIO_TIMEZONE,
} from "@/lib/content"
import { INTL_LOCALES } from "@/lib/i18n"
import {
  LEAD_MINUTES,
  SLOT_MINUTES,
  isBookable,
  nearestBookable,
  parsePick,
  toDateInput,
  toTimeInput,
} from "@/lib/intro-rules"
import type { IntroBooking, IntroStatus } from "@/lib/intro-store"
import { cn } from "@/lib/utils"

/*
 * Administration of intro reservations (/admin/intro).
 *
 * No accounts: the view asks for the admin token and sends it with every
 * request (app/api/intro/admin). It is kept for the tab's lifetime only
 * (sessionStorage), and "Lock" forgets it.
 *
 * Once in, the administrator sees the reservations grouped by day in the
 * studio's timezone and can confirm, reschedule, cancel or reopen each one,
 * and copy a ready-made message to tell the visitor what changed.
 */

const TOKEN_KEY = "intro-admin-token"
const MINUTE = 60_000

type Filter = "upcoming" | "pending" | "confirmed" | "cancelled" | "past"
const FILTERS: { id: Filter; label: string }[] = [
  { id: "upcoming", label: "Upcoming" },
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "past", label: "Past" },
]

const STATUS_LABEL: Record<IntroStatus, string> = {
  // Lower-case keys: one reservation's status, as opposed to the plural
  // filter names ("Pending", "Confirmed"…). Shown in capitals by CSS.
  pending: "pending",
  confirmed: "confirmed",
  cancelled: "cancelled",
}
const STATUS_STYLE: Record<IntroStatus, string> = {
  pending: "border-primary/30 bg-primary/10 text-primary",
  confirmed: "border-success/30 bg-success/10 text-success",
  cancelled: "border-hairline bg-canvas text-muted-ink",
}

const statusOf = (booking: IntroBooking): IntroStatus => booking.status ?? "pending"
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

type Loaded = { bookings: IntroBooking[] } | { error: GateError }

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
    return (await response.json()) as { bookings: IntroBooking[] }
  } catch {
    return { error: "network" }
  }
}

const CHIP =
  "flex items-center gap-1.5 rounded-full border border-hairline bg-surface-card px-3 py-1.5 font-mono text-[11px] tracking-[0.04em] text-ink transition-colors hover:border-hairline-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50"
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
  const [nowMs, setNowMs] = React.useState(0)
  const [filter, setFilter] = React.useState<Filter>("upcoming")
  const [refreshing, setRefreshing] = React.useState(false)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [toast, setToast] = React.useState<{ text: string; bad?: boolean } | null>(null)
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

  // Load the list with a token. Resolves to the reason when it is refused.
  const load = React.useCallback(
    async (withToken: string): Promise<GateError | null> => {
      const result = await fetchBookings(withToken)
      if ("error" in result) return result.error
      setBookings(result.bookings)
      setNowMs(clock())
      return null
    },
    []
  )

  const lock = React.useCallback((reason: GateError | null = null): void => {
    window.sessionStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setBookings([])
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
        setBookings(result.bookings)
        setNowMs(clock())
        setToken(kept)
      }
      setRestored(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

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

  const refresh = React.useCallback(async (): Promise<void> => {
    if (!token) return
    setRefreshing(true)
    const error = await load(token)
    setRefreshing(false)
    if (error === "unauthorized" || error === "not-configured") lock(error)
    else if (error) say(t(GATE_ERROR[error]), true)
  }, [token, load, lock, say, t])

  // Keep the clock and the list fresh while the view is open.
  React.useEffect(() => {
    if (!token) return
    const tick = window.setInterval(() => setNowMs(clock()), 30_000)
    const poll = window.setInterval(() => void refresh(), 60_000)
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
  ): Promise<{ ok: true } | { ok: false; suggestion?: number; reason?: string }> => {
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
          start: startMs === undefined ? undefined : new Date(startMs).toISOString(),
        }),
      })
      if (response.status === 401) {
        lock("unauthorized")
        return { ok: false }
      }
      if (response.status === 409) {
        const data = (await response.json()) as { reason?: string; suggestion?: string }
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
    const hours = Math.round(minutes / 60)
    if (Math.abs(hours) < 36) return fmt.relative.format(hours, "hour")
    return fmt.relative.format(Math.round(hours / 24), "day")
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
  const live = bookings.filter((b) => statusOf(b) !== "cancelled" && endOf(b) > nowMs)
  const counts: Record<Filter, number> = {
    upcoming: live.length,
    pending: live.filter((b) => statusOf(b) === "pending").length,
    confirmed: live.filter((b) => statusOf(b) === "confirmed").length,
    cancelled: bookings.filter((b) => statusOf(b) === "cancelled").length,
    past: bookings.filter((b) => statusOf(b) !== "cancelled" && endOf(b) <= nowMs).length,
  }
  const todayKey = nowMs ? fmt.dayKey.format(new Date(nowMs)) : ""
  const today = live.filter((b) => fmt.dayKey.format(new Date(startOf(b))) === todayKey).length

  const shown = bookings
    .filter((b) => {
      const status = statusOf(b)
      if (filter === "cancelled") return status === "cancelled"
      if (status === "cancelled") return false
      if (filter === "past") return endOf(b) <= nowMs
      if (endOf(b) <= nowMs) return false
      return filter === "upcoming" || status === filter
    })
    .sort((a, b) =>
      filter === "past" || filter === "cancelled"
        ? startOf(b) - startOf(a)
        : startOf(a) - startOf(b)
    )

  const groups: { key: string; label: string; items: IntroBooking[] }[] = []
  for (const booking of shown) {
    const date = new Date(startOf(booking))
    const key = fmt.dayKey.format(date)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(booking)
    else groups.push({ key, label: fmt.day.format(date), items: [booking] })
  }

  // --- Gate ----------------------------------------------------------------------
  if (!token) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-canvas px-6 py-16">
        {restored ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              const value = new FormData(event.currentTarget).get("token")
              void unlock(typeof value === "string" ? value.trim() : "")
            }}
            className="w-full max-w-[380px] rounded-xl border border-hairline bg-surface-card p-7 shadow-[0_24px_64px_-32px_rgba(38,37,30,0.35)]"
          >
            <span
              aria-hidden
              className="flex size-10 items-center justify-center rounded-md bg-ink text-canvas"
            >
              <LockKeyIcon size={20} weight="bold" />
            </span>
            <h1 className="mt-5 text-xl tracking-[-0.015em] text-ink">
              {t("Intro calls")}
            </h1>
            <p className="mt-1.5 text-sm leading-[1.5] text-body">
              {t("Enter the admin token to manage the reservations.")}
            </p>
            <label className="mt-6 flex flex-col gap-1.5">
              <span className="eyebrow text-muted-ink">{t("Admin token")}</span>
              <input
                name="token"
                type="password"
                autoComplete="off"
                autoFocus
                required
                aria-invalid={gateError === "unauthorized"}
                className={cn(FIELD, "font-mono")}
              />
            </label>
            <p
              aria-live="polite"
              className="mt-2 min-h-5 font-mono text-[11px] tracking-[0.02em] text-primary"
            >
              {gateError ? t(GATE_ERROR[gateError]) : ""}
            </p>
            <Button
              type="submit"
              disabled={checking}
              className="mt-2 h-11 w-full rounded-md bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-active"
            >
              {checking ? t("Checking…") : t("Unlock")}
            </Button>
          </form>
        ) : null}
      </main>
    )
  }

  // --- Dashboard -------------------------------------------------------------------
  const stats: { label: string; value: number; tone?: string }[] = [
    { label: "Today", value: today },
    { label: "Pending", value: counts.pending, tone: "text-primary" },
    { label: "Confirmed", value: counts.confirmed, tone: "text-success" },
    { label: "Cancelled", value: counts.cancelled, tone: "text-muted-ink" },
  ]

  return (
    <main className="min-h-svh bg-canvas">
      <div className="mx-auto w-full max-w-[920px] px-5 py-8 sm:px-8 sm:py-12">
        {/* Top bar */}
        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-hidden
            className="flex size-9 items-center justify-center rounded-md bg-ink text-canvas"
          >
            <CalendarCheckIcon size={18} weight="bold" />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-[10.5px] tracking-[0.12em] text-muted-ink uppercase">
              amvsoft.tech / admin
            </div>
            <h1 className="text-xl leading-tight tracking-[-0.015em] text-ink">
              {t("Intro calls")}
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className={CHIP}
            >
              <ArrowClockwiseIcon
                size={12}
                weight="bold"
                aria-hidden
                className={cn(refreshing && "animate-spin")}
              />
              {t("Refresh")}
            </button>
            <button type="button" onClick={() => lock()} className={CHIP}>
              <SignOutIcon size={12} weight="bold" aria-hidden />
              {t("Lock")}
            </button>
          </div>
        </div>

        {/* Stats */}
        <dl className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-hairline bg-surface-card px-4 py-3.5"
            >
              <dt className="eyebrow text-muted-ink">{t(stat.label)}</dt>
              <dd
                className={cn(
                  "mt-1 text-[1.75rem] leading-none tracking-[-0.02em] tabular-nums",
                  stat.tone ?? "text-ink"
                )}
              >
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>

        {/* Filters */}
        <div className="mt-7 flex flex-wrap items-center gap-1.5 border-b border-hairline pb-3">
          {FILTERS.map((item) => {
            const active = item.id === filter
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  active
                    ? "border-ink bg-ink text-canvas"
                    : "border-transparent text-body hover:border-hairline hover:text-ink"
                )}
              >
                {t(item.label)}
                <span
                  className={cn(
                    "font-mono text-[11px] tabular-nums",
                    active ? "text-canvas/70" : "text-muted-ink"
                  )}
                >
                  {counts[item.id]}
                </span>
              </button>
            )
          })}
          <span className="ml-auto hidden font-mono text-[11px] tracking-[0.04em] text-muted-ink sm:block">
            {STUDIO_HOURS.open}–{STUDIO_HOURS.close} · {t("Lima time")}
          </span>
        </div>

        {/* List */}
        {groups.length === 0 ? (
          <div className="mt-10 flex flex-col items-center rounded-xl border border-dashed border-hairline-strong px-6 py-14 text-center">
            <CalendarBlankIcon size={28} className="text-muted-ink" aria-hidden />
            <p className="mt-3 text-[15px] text-ink">{t("Nothing here.")}</p>
            <p className="mt-1 text-sm text-body">
              {t("Reservations made from the site will show up in this list.")}
            </p>
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.key} className="mt-8">
              <h2 className="flex items-center gap-3 font-mono text-[11px] tracking-[0.1em] text-muted-ink uppercase">
                <span className="text-ink">{group.label}</span>
                {group.key === todayKey ? (
                  <span className="rounded-full bg-ink px-2 py-0.5 text-[9.5px] text-canvas">
                    {t("Today")}
                  </span>
                ) : null}
                <span aria-hidden className="h-px flex-1 bg-hairline" />
              </h2>
              <ul className="mt-3 flex flex-col gap-2.5">
                {group.items.map((booking) => {
                  const status = statusOf(booking)
                  const start = startOf(booking)
                  const over = endOf(booking) <= nowMs
                  const busy = busyId === booking.id
                  const link = `${MEETING_BASE_URL}/${booking.room}`
                  return (
                    <li
                      key={booking.id}
                      className={cn(
                        "rounded-xl border bg-surface-card p-4 transition-[border-color,opacity] sm:p-5",
                        status === "pending" && !over
                          ? "border-primary/35"
                          : "border-hairline",
                        (status === "cancelled" || over) && "opacity-75",
                        busy && "opacity-60"
                      )}
                    >
                      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
                        <div className="w-[76px] shrink-0">
                          <div
                            className={cn(
                              "text-[1.5rem] leading-none tracking-[-0.02em] text-ink tabular-nums",
                              status === "cancelled" && "line-through decoration-1"
                            )}
                          >
                            {fmt.time.format(new Date(start))}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1 font-mono text-[10.5px] tracking-[0.04em] text-muted-ink">
                            <ClockIcon size={11} aria-hidden />
                            {INTRO_MINUTES} min
                          </div>
                        </div>

                        <div className="min-w-0 flex-1 basis-[200px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[15px] font-medium text-ink">
                              {booking.name || t("No name")}
                            </span>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] uppercase",
                                STATUS_STYLE[status]
                              )}
                            >
                              {t(STATUS_LABEL[status])}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] tracking-[0.02em] text-muted-ink">
                            {relative(start)}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <a
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group/link inline-flex min-w-0 items-center gap-1 font-mono text-[12px] text-ink underline-offset-4 hover:underline"
                            >
                              <span className="truncate">
                                {link.replace(/^https?:\/\//, "")}
                              </span>
                              <ArrowUpRightIcon size={11} weight="bold" aria-hidden />
                            </a>
                            <button
                              type="button"
                              onClick={() => copyText(link, t("Link copied."))}
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-ink hover:text-ink"
                            >
                              <CopyIcon size={11} weight="bold" aria-hidden />
                              {t("Copy")}
                            </button>
                          </div>
                        </div>

                        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
                          {status === "cancelled" ? (
                            <button
                              type="button"
                              disabled={busy || over}
                              onClick={() => void act(booking, "reopen")}
                              className={CHIP}
                            >
                              <ArrowCounterClockwiseIcon size={12} weight="bold" aria-hidden />
                              {t("Reopen")}
                            </button>
                          ) : (
                            <>
                              {status === "pending" && !over ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void act(booking, "confirm")}
                                  className={cn(
                                    CHIP,
                                    "border-success bg-success text-white hover:border-success hover:opacity-90"
                                  )}
                                >
                                  <CheckIcon size={12} weight="bold" aria-hidden />
                                  {t("Confirm")}
                                </button>
                              ) : null}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setMoving(booking)}
                                className={CHIP}
                              >
                                <CalendarBlankIcon size={12} weight="bold" aria-hidden />
                                {t("Reschedule")}
                              </button>
                              {!over ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setCancelling(booking)}
                                  className={cn(CHIP, "hover:border-primary/50 hover:text-primary")}
                                >
                                  <ProhibitIcon size={12} weight="bold" aria-hidden />
                                  {t("Cancel")}
                                </button>
                              ) : null}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              copyText(messageFor(booking), t("Message copied."))
                            }
                            title={t("Copy a message for the visitor")}
                            className={CHIP}
                          >
                            <ChatCircleTextIcon size={12} weight="bold" aria-hidden />
                            {t("Message")}
                          </button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))
        )}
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
              {t("Its time becomes available again. You can reopen it later if the time is still free.")}
            </AlertDialog.Description>
            <div className="mt-6 flex justify-end gap-2">
              <AlertDialog.Cancel className={CHIP}>{t("Keep it")}</AlertDialog.Cancel>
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
              say(t("Reservation moved. It is pending until the visitor agrees."))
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
              "flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] shadow-[0_12px_32px_-12px_rgba(38,37,30,0.5)] animate-in fade-in-0 slide-in-from-bottom-2",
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
  // The administrator isn't held to the visitor's lead time.
  const relaxed = (now: number): number => now - LEAD_MINUTES * MINUTE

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
    const at = nearestBookable(picked, relaxed(now), others)
    setDay(toDateInput(at))
    setTime(toTimeInput(at))
    setNotice(at !== picked ? "moved" : null)
  }

  const when = parsePick(day, time)
  const valid = isBookable(when, relaxed(nowMs), others)
  const changed = when !== original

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
                {t("Your time")}: <span className="text-ink">{format(when)}</span>
                <br />
                {t("Lima time")}:{" "}
                <span className="text-ink">{format(when, STUDIO_TIMEZONE)}</span>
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
            {t("Hours")}: {STUDIO_HOURS.open}–{STUDIO_HOURS.close} · {t("Lima time")}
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
            {t("The meeting link stays the same. The reservation goes back to pending.")}
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
