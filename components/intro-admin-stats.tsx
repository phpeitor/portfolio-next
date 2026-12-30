"use client"

import * as React from "react"
import { motion } from "motion/react"

import { addDays } from "@/components/intro-admin-calendar"
import { useLanguage } from "@/components/language-provider"
import { INTL_LOCALES, LANGUAGES, LANGUAGE_LABELS } from "@/lib/i18n"
import type { DayStats, SiteStats } from "@/lib/site-stats"
import { cn } from "@/lib/utils"

/*
 * Site visits in the admin panel: how many people came, how many opened the
 * booking form and how many reserved, with visitors per day. Reservations come
 * from the bookings themselves, counted from the first day with visits so the
 * three figures cover the same days.
 */

const RANGES = [7, 30, 90] as const

const visitsOf = (day: DayStats | undefined): number =>
  Object.values(day?.visits ?? {}).reduce((sum, n) => sum + n, 0)

type Props = {
  stats: SiteStats
  /** Day each reservation was made, "2026-12-30". */
  reservedOn: string[]
  today: string
}

export function IntroAdminStats({
  stats,
  reservedOn,
  today,
}: Props): React.ReactElement {
  const { t, language } = useLanguage()
  const [length, setLength] = React.useState<number>(30)
  const [active, setActive] = React.useState<string | null>(null)

  const locale = INTL_LOCALES[language]
  const dayFormat = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  })
  const label = (day: string): string =>
    dayFormat.format(new Date(`${day}T12:00:00Z`))
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  })

  const since = Object.keys(stats).sort()[0]
  const days = Array.from({ length }, (_, i) => addDays(today, i - length + 1))
  const from = since && since > days[0] ? since : days[0]
  const visits = days.reduce((sum, day) => sum + visitsOf(stats[day]), 0)
  const opens = days.reduce((sum, day) => sum + (stats[day]?.opens ?? 0), 0)
  const reserved = since
    ? reservedOn.filter((day) => day >= from && day <= today).length
    : 0
  const top = Math.max(1, ...days.map((day) => visitsOf(stats[day])))
  const byLanguage = LANGUAGES.map((code) => ({
    code,
    count: days.reduce((sum, day) => sum + (stats[day]?.visits[code] ?? 0), 0),
  }))

  const share = (part: number): string =>
    visits > 0 ? `${percent.format(part / visits)} ${t("of visitors")}` : ""
  const figures = [
    { label: "Visitors", value: visits, note: "" },
    { label: "Opened the booking form", value: opens, note: share(opens) },
    { label: "Reserved", value: reserved, note: share(reserved) },
  ]

  return (
    <section
      aria-labelledby="site-visits"
      className="mt-12 border-t border-hairline pt-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="site-visits"
          className="text-xl tracking-[-0.02em] text-ink"
        >
          {t("Site visits")}
        </h2>
        <div role="group" aria-label={t("Period")} className="flex gap-1">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={range === length}
              onClick={() => setLength(range)}
              className="h-9 rounded-md px-3 text-[13px] text-body transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-ink aria-pressed:text-canvas"
            >
              {range} {t("days")}
            </button>
          ))}
        </div>
      </div>

      {!since ? (
        <p className="mt-4 text-sm text-body">
          {t("No visits counted yet. They show up here as people come in.")}
        </p>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10">
          <dl className="grid grid-cols-3 gap-4 lg:grid-cols-1 lg:gap-5">
            {figures.map((figure) => (
              <div key={figure.label} className="flex flex-col">
                <dt className="text-[13px] leading-tight text-body">
                  {t(figure.label)}
                </dt>
                <dd className="order-first text-[2rem] leading-tight tracking-[-0.03em] text-ink">
                  {figure.value.toLocaleString(locale)}
                </dd>
                {figure.note ? (
                  <dd className="mt-0.5 text-[13px] leading-tight text-muted-ink">
                    {figure.note}
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>

          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-4 text-[13px] text-body">
              <span>{t("Visitors per day")}</span>
              <span aria-live="polite" className="text-ink tabular-nums">
                {active
                  ? `${label(active)} · ${
                      active < since
                        ? t("not measured yet")
                        : `${t("Visitors")}: ${visitsOf(stats[active])} · ${t("Opened")}: ${stats[active]?.opens ?? 0}`
                    }`
                  : `${t("Highest")}: ${top}`}
              </span>
            </div>
            <div
              aria-hidden
              onPointerLeave={() => setActive(null)}
              className="mt-3 flex h-44 border-b border-hairline-strong"
            >
              {days.map((day) => {
                const count = visitsOf(stats[day])
                return (
                  <motion.div
                    key={day}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    onPointerEnter={() => setActive(day)}
                    onPointerDown={() => setActive(day)}
                    className={cn(
                      "flex min-w-0 flex-1 items-end justify-center px-px",
                      active === day && "bg-ink/6"
                    )}
                  >
                    <div
                      className="w-full max-w-6 rounded-t-[4px] bg-ink transition-[height] duration-[380ms] ease-out motion-reduce:transition-none"
                      style={{
                        height: `${(count / top) * 100}%`,
                        minHeight: count > 0 ? 3 : 0,
                      }}
                    />
                  </motion.div>
                )
              })}
            </div>
            <div className="mt-2 flex justify-between text-[13px] text-muted-ink">
              <span>{label(days[0])}</span>
              <span>{t("Today")}</span>
            </div>
            <table className="sr-only">
              <caption>{t("Visitors per day")}</caption>
              <tbody>
                {days
                  .filter((day) => stats[day])
                  .map((day) => (
                    <tr key={day}>
                      <th scope="row">{label(day)}</th>
                      <td>{visitsOf(stats[day])}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p className="mt-4 text-[13px] leading-[1.5] text-body">
              {byLanguage
                .map(({ code, count }) => `${LANGUAGE_LABELS[code].name} ${count}`)
                .join(" · ")}
              <br />
              {t("Each person counts once a day.")} {t("Measured since")}{" "}
              {label(since)}.
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
