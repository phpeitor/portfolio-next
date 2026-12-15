"use client"

import * as React from "react"
import { DayPicker } from "react-day-picker"
import { de, enUS, es } from "react-day-picker/locale"
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { toDateInput } from "@/lib/intro-rules"
import { cn } from "@/lib/utils"

/*
 * Date search for the admin list: a month calendar that marks the days with
 * reservations and selects one day or a range. Days travel as yyyy-mm-dd keys
 * in the studio's timezone; the Date objects here only carry that calendar day.
 */

export type DayRange = { from: string; to: string }

const LOCALES = { en: enUS, es, de }

const toDate = (key: string): Date => new Date(`${key}T00:00`)
const toKey = (date: Date): string => toDateInput(date.getTime())

/** The day `days` after `key`. */
export function addDays(key: string, days: number): string {
  const date = toDate(key)
  date.setDate(date.getDate() + days)
  return toKey(date)
}

function monthOf(key: string): DayRange {
  const date = toDate(key)
  return {
    from: toKey(new Date(date.getFullYear(), date.getMonth(), 1)),
    to: toKey(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
  }
}

const same = (a: DayRange | null, b: DayRange): boolean =>
  a?.from === b.from && a?.to === b.to

type Props = {
  today: string
  range: DayRange | null
  onChange: (range: DayRange | null) => void
  /** Days with at least one pending call. */
  pendingDays: string[]
  /** Days whose calls need nothing from the administrator. */
  otherDays: string[]
}

export function IntroAdminCalendar({
  today,
  range,
  onChange,
  pendingDays,
  otherDays,
}: Props): React.ReactElement {
  const { t, language } = useLanguage()
  const [month, setMonth] = React.useState(() => toDate(range?.from ?? today))

  const choose = (next: DayRange | null): void => {
    onChange(next)
    if (next) setMonth(toDate(next.from))
  }
  const shortcuts: { label: string; range: DayRange }[] = [
    { label: "Today", range: { from: today, to: today } },
    { label: "Next 7 days", range: { from: today, to: addDays(today, 6) } },
    { label: "This month", range: monthOf(today) },
  ]

  const navButton =
    "flex size-8 items-center justify-center rounded-md text-body transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
  const dot =
    "after:absolute after:bottom-1 after:left-1/2 after:z-10 after:size-1 after:-translate-x-1/2 after:rounded-full"

  return (
    <div>
      <DayPicker
        mode="range"
        locale={LOCALES[language]}
        today={toDate(today)}
        month={month}
        onMonthChange={setMonth}
        selected={
          range ? { from: toDate(range.from), to: toDate(range.to) } : undefined
        }
        onSelect={(next, day) => {
          // A finished range starts over from the day just clicked; clicking
          // the only selected day clears the search.
          const key = toKey(day)
          if (range && range.from !== range.to) onChange({ from: key, to: key })
          else if (next?.from) {
            onChange({
              from: toKey(next.from),
              to: toKey(next.to ?? next.from),
            })
          } else onChange(null)
        }}
        showOutsideDays
        modifiers={{
          pending: pendingDays.map(toDate),
          other: otherDays.map(toDate),
        }}
        modifiersClassNames={{
          pending: cn(dot, "after:bg-primary"),
          other: cn(dot, "after:bg-muted-soft"),
        }}
        components={{
          Chevron: ({ orientation }) =>
            orientation === "left" ? (
              <CaretLeftIcon size={14} weight="bold" />
            ) : (
              <CaretRightIcon size={14} weight="bold" />
            ),
        }}
        classNames={{
          root: "relative",
          month_caption: "flex h-8 items-center px-1.5",
          caption_label:
            "text-[15px] font-medium text-ink first-letter:uppercase",
          nav: "absolute top-0 right-0 z-10 flex gap-0.5",
          button_previous: navButton,
          button_next: navButton,
          month_grid: "mt-3 w-full table-fixed border-collapse",
          weekday: "h-8 text-[12px] font-normal text-muted-ink",
          day: "relative p-0 py-px text-center",
          day_button:
            "relative h-10 w-full rounded-md text-[13px] text-ink tabular-nums transition-colors hover:bg-ink/8 focus-visible:outline-2 focus-visible:outline-primary",
          today: "[&>button]:font-semibold [&>button]:text-primary",
          outside: "[&>button]:text-muted-soft",
          range_start:
            "[&>button]:bg-ink [&>button]:text-canvas [&>button]:hover:bg-ink",
          range_end:
            "[&>button]:bg-ink [&>button]:text-canvas [&>button]:hover:bg-ink",
          range_middle: "[&>button]:rounded-none [&>button]:bg-ink/8",
        }}
      />
      <div className="mt-4 flex flex-wrap gap-1.5">
        {shortcuts.map((item) => {
          const active = same(range, item.range)
          return (
            <button
              key={item.label}
              type="button"
              aria-pressed={active}
              onClick={() => choose(active ? null : item.range)}
              className={cn(
                "h-8 rounded-full border px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                active
                  ? "border-ink bg-ink text-canvas"
                  : "border-hairline-strong text-body-strong hover:border-ink"
              )}
            >
              {t(item.label)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
