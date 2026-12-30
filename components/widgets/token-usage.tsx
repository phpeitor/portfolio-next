"use client"

import * as React from "react"
import Link from "next/link"
import {
  AnimatePresence,
  motion,
  type Transition,
} from "motion/react"
import { ArrowUpRightIcon, GaugeIcon, XIcon } from "@phosphor-icons/react"

import { ModelLogo } from "@/components/widgets/model-logo"

import { cn } from "@/lib/utils"
import { useLanguage } from "@/components/language-provider"
import { INTL_LOCALES, type Language } from "@/lib/i18n"
import type { ModelRankings } from "@/lib/model-rankings"
import { useReducedMotion } from "@/lib/use-reduced-motion"

const PERIOD = {
  label: "daily",
}

const OPACITY_LADDER = [1, 0.72, 0.5, 0.34, 0.24]

// Spotlight cycles through the top rows (the ones visible without scrolling).
const SPOTLIGHT_ROWS = 5
const SPOTLIGHT_MS = 2400
const PILL_LOGO_MS = 1800
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

/** Counts from 0 up to `target` once on mount (skipped for reduced motion). */
function useCountUp(target: number, enabled: boolean, durationMs = 1100) {
  const [value, setValue] = React.useState(0)

  React.useEffect(() => {
    if (!enabled) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      setValue(target * (1 - Math.pow(1 - t, 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, enabled, durationMs])

  return enabled ? value : target
}

/** Advances 0..count-1 on an interval; pauses while the tab is hidden. */
function useCycle(count: number, intervalMs: number, paused: boolean) {
  const [index, setIndex] = React.useState(0)

  React.useEffect(() => {
    if (paused || count < 2) return
    const id = window.setInterval(() => {
      if (document.hidden) return
      setIndex((i) => (i + 1) % count)
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [count, intervalMs, paused])

  return count ? index % count : 0
}

function formatTokens(value: number): string {
  const units = [
    { threshold: 1_000_000_000, suffix: "B" },
    { threshold: 1_000_000, suffix: "M" },
    { threshold: 1_000, suffix: "K" },
  ]
  const unit = units.find(({ threshold }) => value >= threshold)

  if (!unit) return new Intl.NumberFormat("en-US").format(value)

  const amount = value / unit.threshold
  const maximumFractionDigits = amount >= 100 ? 0 : amount >= 10 ? 1 : 2
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits,
  }).format(amount)}${unit.suffix}`
}

function formatUpdatedAt(value: string, language: Language): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return (
    new Intl.DateTimeFormat(INTL_LOCALES[language], {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: language === "en",
      timeZone: "America/Lima",
    }).format(date) + " PET"
  )
}

type Props = {
  className?: string
  rankings: ModelRankings | null
}

export function TokenUsage({
  className,
  rankings,
}: Props): React.ReactElement {
  const { language, t } = useLanguage()
  // Starts as the compact pill; the card opens on request.
  const [collapsed, setCollapsed] = React.useState(true)
  // Pill and card replace each other: once used, hand the focus over.
  const [used, setUsed] = React.useState(false)
  const toggle = (next: boolean): void => {
    setUsed(true)
    setCollapsed(next)
  }
  const [hovered, setHovered] = React.useState<number | null>(null)
  const prefersReducedMotion = useReducedMotion()
  const animate = !prefersReducedMotion

  const fadeTransition: Transition = prefersReducedMotion
    ? { duration: 0 }
    : {
        duration: 0.18,
        ease: "easeOut",
      }

  const fade = {
    initial: prefersReducedMotion ? false : { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: fadeTransition,
  }
  const rows = rankings?.rows ?? []
  const totalTokens = rankings?.totalTokens ?? 0
  const displayRows = rows.map((row, index) => ({
    ...row,
    share: totalTokens ? row.tokens / totalTokens : 0,
    opacity: OPACITY_LADDER[index] ?? OPACITY_LADDER.at(-1)!,
  }))

  const spotlightCount = animate
    ? Math.min(SPOTLIGHT_ROWS, displayRows.length)
    : 0
  const cycled = useCycle(
    spotlightCount,
    SPOTLIGHT_MS,
    collapsed || hovered !== null
  )
  const active = hovered ?? (spotlightCount ? cycled : -1)

  const vendors = Array.from(new Set(displayRows.map((row) => row.vendor)))
  const pillVendorIndex = useCycle(
    animate ? vendors.length : 0,
    PILL_LOGO_MS,
    !collapsed
  )
  const pillVendor = vendors[pillVendorIndex]

  const countedTotal = useCountUp(totalTokens, animate && !collapsed)

  return (
    <AnimatePresence initial={false} mode="wait">
      {collapsed ? (
        <motion.button
          key="pill"
          type="button"
          onClick={() => toggle(false)}
          autoFocus={used}
          aria-expanded={false}
          aria-label={t("Show token usage details")}
          {...fade}
          className={cn(
            "caption-uppercase inline-flex items-center gap-2 rounded-full border border-overlay-cream/15 bg-overlay-ink/55 px-3.5 py-2 text-overlay-cream/85 shadow-sm backdrop-blur-[10px] transition-colors hover:text-overlay-cream focus-visible:ring-2 focus-visible:ring-overlay-cream/45 focus-visible:outline-none",
            className
          )}
        >
          {pillVendor ? (
            <span className="relative inline-flex size-[18px] shrink-0 overflow-hidden rounded-full">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span
                  key={pillVendor}
                  initial={animate ? { y: 14, opacity: 0, scale: 0.6 } : false}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: -14, opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.38, ease: EASE_OUT }}
                  className="absolute inset-0"
                >
                  <ModelLogo vendor={pillVendor} size={18} />
                </motion.span>
              </AnimatePresence>
            </span>
          ) : (
            <GaugeIcon
              size={14}
              weight="regular"
              className="shrink-0 text-overlay-cream/60"
              aria-hidden
            />
          )}

          <span className="truncate">{t("Token usage")}</span>

          <span className="font-mono text-[10px] tracking-[0.04em] text-overlay-cream/55">
            {rankings ? formatTokens(totalTokens) : t("offline")}
          </span>
        </motion.button>
      ) : (
        <motion.aside
          key="panel"
          aria-label={t("Global model usage")}
          {...fade}
          className={cn(
            "w-[300px] max-w-[calc(100vw-3rem)] overflow-hidden rounded-xl border border-overlay-cream/15 bg-overlay-ink/55 p-5 text-overlay-cream shadow-sm backdrop-blur-[10px]",
            className
          )}
        >
          <div className="flex min-w-0 items-center justify-between gap-3 whitespace-nowrap">
            <button
              type="button"
              onClick={() => toggle(true)}
              aria-label={t("Hide token usage details")}
              className="caption-uppercase inline-flex min-w-0 items-center gap-2 rounded-full text-overlay-cream/85 transition-colors hover:text-overlay-cream focus-visible:ring-2 focus-visible:ring-overlay-cream/45 focus-visible:outline-none"
            >
              <GaugeIcon
                size={14}
                weight="regular"
                className="shrink-0 text-overlay-cream/60"
                aria-hidden
              />

              <span className="truncate">{t("Token usage")}</span>

              <span className="text-overlay-cream/70">· {t(PERIOD.label)}</span>
            </button>

            <button
              type="button"
              onClick={() => toggle(true)}
              autoFocus={used}
              aria-label={t("Hide token usage details")}
              className="-mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-overlay-cream/55 transition-colors hover:bg-overlay-cream/10 hover:text-overlay-cream focus-visible:ring-2 focus-visible:ring-overlay-cream/45 focus-visible:outline-none"
            >
              <XIcon size={13} weight="bold" />
            </button>
          </div>

          <div>
            <div className="mt-4 border-t border-overlay-cream/12 pt-4">
              <div className="flex items-baseline gap-2">
                <p className="text-[30px] leading-none tracking-[-0.025em]">
                  {rankings ? formatTokens(countedTotal) : "—"}
                </p>
                <p className="text-[12px] text-overlay-cream/60">
                  {t("tokens")}
                </p>
                <div
                  className="ml-auto flex shrink-0 -space-x-1.5 self-center"
                  aria-hidden
                >
                  {vendors.slice(0, 4).map((vendor, index) => (
                    <motion.span
                      key={vendor}
                      className="relative"
                      style={{ zIndex: 4 - index }}
                      initial={
                        animate ? { opacity: 0, scale: 0.4, x: 8 } : false
                      }
                      animate={
                        animate
                          ? {
                              opacity: 1,
                              scale: 1,
                              x: 0,
                              y: [0, -2.5, 0],
                            }
                          : { opacity: 1 }
                      }
                      transition={{
                        opacity: { delay: 0.1 + index * 0.07, duration: 0.3 },
                        scale: {
                          delay: 0.1 + index * 0.07,
                          duration: 0.4,
                          ease: EASE_OUT,
                        },
                        x: {
                          delay: 0.1 + index * 0.07,
                          duration: 0.4,
                          ease: EASE_OUT,
                        },
                        y: {
                          delay: 0.8 + index * 0.18,
                          duration: 1.6,
                          repeat: Infinity,
                          repeatDelay: 1.2,
                          ease: "easeInOut",
                        },
                      }}
                    >
                      <ModelLogo vendor={vendor} size={20} />
                    </motion.span>
                  ))}
                </div>
              </div>

              <div
                role="img"
                aria-label={t("Share of usage by model")}
                className="mt-3 flex h-[6px] gap-[2px]"
              >
                {displayRows.map((row, index) => (
                  <motion.div
                    key={row.model}
                    initial={animate ? { width: 0 } : false}
                    animate={{
                      width: `${row.share * 100}%`,
                      opacity:
                        active === -1
                          ? row.opacity
                          : index === active
                            ? 1
                            : row.opacity * 0.55,
                      scaleY: index === active ? 1.5 : 1,
                    }}
                    transition={{
                      width: {
                        delay: 0.15 + index * 0.06,
                        duration: 0.7,
                        ease: EASE_OUT,
                      },
                      opacity: { duration: 0.35 },
                      scaleY: { duration: 0.35, ease: EASE_OUT },
                    }}
                    className="h-full min-w-[3px] rounded-[1px] bg-overlay-cream"
                  />
                ))}
              </div>
            </div>

            <ol
              onMouseLeave={() => setHovered(null)}
              className="-mx-2 mt-3 max-h-40 [scrollbar-width:thin] [scrollbar-color:rgba(247,246,241,0.35)_transparent] space-y-0.5 overflow-y-auto pr-1"
            >
              {displayRows.map((row, index) => (
                <motion.li
                  key={row.model}
                  onMouseEnter={() => setHovered(index)}
                  initial={animate ? { opacity: 0, x: 12 } : false}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: 0.2 + index * 0.05,
                    duration: 0.45,
                    ease: EASE_OUT,
                  }}
                  className="relative flex items-center justify-between gap-3 rounded-md px-2 py-[5px] text-[13px]"
                >
                  {index === active && (
                    <motion.span
                      layoutId="token-usage-spotlight"
                      aria-hidden
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 34,
                      }}
                      className="absolute inset-0 -z-0 rounded-md bg-overlay-cream/[0.08] ring-1 ring-overlay-cream/10"
                    />
                  )}

                  <div className="relative flex min-w-0 items-center gap-2">
                    <span className="relative inline-flex shrink-0">
                      {index === active && animate && (
                        <motion.span
                          key={`pulse-${active}`}
                          aria-hidden
                          initial={{ opacity: 0.55, scale: 1 }}
                          animate={{ opacity: 0, scale: 1.9 }}
                          transition={{
                            duration: 1.2,
                            ease: "easeOut",
                            repeat: Infinity,
                          }}
                          className="absolute inset-0 rounded-full border border-overlay-cream/60"
                        />
                      )}
                      <motion.span
                        animate={{
                          opacity:
                            index === active ? 1 : Math.max(row.opacity, 0.45),
                          scale: index === active ? 1.12 : 1,
                          rotate:
                            index === active && animate ? [0, -10, 8, 0] : 0,
                        }}
                        transition={{ duration: 0.45, ease: EASE_OUT }}
                        className="inline-flex"
                      >
                        <ModelLogo vendor={row.vendor} size={20} />
                      </motion.span>
                    </span>

                    <span
                      className={cn(
                        "truncate",
                        index === 0 || index === active
                          ? "text-overlay-cream"
                          : "text-overlay-cream/85"
                      )}
                    >
                      {row.model}
                    </span>

                    <span className="shrink-0 font-mono text-[10px] tracking-[0.04em] text-overlay-cream/40">
                      {row.vendor}
                    </span>
                  </div>

                  <div className="relative shrink-0 font-mono tabular-nums">
                    <span
                      className={cn(
                        "text-[12px]",
                        index === 0 || index === active
                          ? "text-overlay-cream"
                          : "text-overlay-cream/70"
                      )}
                    >
                      {formatTokens(row.tokens)}
                    </span>
                  </div>
                </motion.li>
              ))}
            </ol>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-overlay-cream/12 pt-3">
              <p className="font-mono text-[11px] tracking-[0.04em] text-overlay-cream/55">
                {rankings
                  ? `${t("Updated")} ${formatUpdatedAt(rankings.updatedAt, language)}`
                  : t("Global data unavailable")}
              </p>

              <Link
                href={rankings?.sourceUrl ?? "https://openrouter.ai/rankings"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 text-[12px] text-overlay-cream/85 transition-colors hover:text-overlay-cream focus-visible:ring-2 focus-visible:ring-overlay-cream/45 focus-visible:outline-none"
              >
                {t("See breakdown")}
                <ArrowUpRightIcon size={12} weight="bold" />
              </Link>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
