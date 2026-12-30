"use client"

import * as React from "react"
import { motion, useInView, type Variants } from "motion/react"
import { PauseIcon, PlayIcon } from "@phosphor-icons/react"

import { Reveal, RevealGroup } from "@/components/reveal"
import { SectionHead, SectionShell } from "@/components/section-shell"
import { APPROACH_STEPS } from "@/lib/content"
import { REVEAL_EASE } from "@/lib/motion"
import { useLanguage } from "@/components/language-provider"
import { cn } from "@/lib/utils"
import type { ApproachScene } from "@/components/widgets/approach-scene"
import { useReducedMotion } from "@/lib/use-reduced-motion"

/*
 * Approach: four steps told by one 3D object.
 *
 * A stage above the steps holds a small cluster of blocks (three.js, tweened
 * with GSAP — see widgets/approach-scene.ts). The active step decides its
 * shape, and on desktop the object travels to sit over that step's column, so
 * the four moves read as one path:
 *
 *   - lg and up: the steps auto-advance while the section is on screen; the
 *     active step's top rule fills as its countdown. Hovering or clicking a
 *     step selects it and holds it.
 *   - below md: the stage sticks under the header and the step crossing the
 *     middle of the screen is the active one, so scrolling drives the story.
 *
 * The stage also explains itself: a "Goal" tag follows the accent block
 * through every step, a one-line caption says what the shape means, the
 * layers are named, and station dots mark the path on desktop. Auto-advance
 * can be paused.
 *
 * The scene is loaded on demand when the section approaches the viewport.
 * Reduced motion or no WebGL → no stage; the steps stand on their own.
 */

// The top rule traces left-to-right as the steps land, reading the four moves
// as one ordered path rather than four separate cells.
const drawRule: Variants = {
  hidden: { scaleX: 0 },
  show: { scaleX: 1, transition: { duration: 0.7, ease: REVEAL_EASE } },
}

// What the object is showing at each step, in plain words.
const CAPTIONS = [
  "27 ideas, one goal",
  "4 blocks kept, 23 removed",
  "In layers: interface, API, data",
  "One piece, nothing extra",
] as const

// Callouts beside the three layers of step 03, top to bottom.
const LAYERS = ["Interface", "API", "Data"] as const

/** How long each step holds before the next one, in ms. */
const DWELL_MS = 4600

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(false)
  React.useEffect(() => {
    const mq = window.matchMedia(query)
    const sync = (): void => setMatches(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [query])
  return matches
}

export function Approach(): React.ReactElement {
  const { t } = useLanguage()
  const reduceMotion = useReducedMotion() ?? false
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const isPhone = useMediaQuery("(max-width: 767px)")

  const sectionRef = React.useRef<HTMLElement>(null)
  const stageRef = React.useRef<HTMLDivElement>(null)
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const stepRefs = React.useRef<(HTMLLIElement | null)[]>([])
  const sceneRef = React.useRef<ApproachScene | null>(null)
  const goalRef = React.useRef<HTMLDivElement>(null)
  const layerRefs = React.useRef<(HTMLDivElement | null)[]>([])

  const nearView = useInView(sectionRef, { margin: "400px", once: true })
  const inView = useInView(sectionRef, { margin: "-15% 0px -15% 0px" })

  const [active, setActive] = React.useState(0)
  // Bumped whenever the countdown should restart from zero.
  const [cycle, setCycle] = React.useState(0)
  const [held, setHeld] = React.useState(false)
  const [paused, setPaused] = React.useState(false)
  // Column centres on desktop, in px from the stage's left edge.
  const [stations, setStations] = React.useState<number[]>([])
  const [sceneState, setSceneState] = React.useState<"idle" | "ready" | "failed">("idle")

  // Latest active step, for callbacks that outlive a render (resize).
  const activeRef = React.useRef(active)
  React.useEffect(() => {
    activeRef.current = active
  }, [active])

  const staged = !reduceMotion && sceneState !== "failed"
  const autoplay =
    staged && sceneState === "ready" && inView && !held && !paused && !isPhone

  // Where the object should sit for a step: over its column on desktop,
  // centred otherwise. In px from the centre of the stage.
  const offsetFor = React.useCallback(
    (index: number): number => {
      const stage = stageRef.current
      const step = stepRefs.current[index]
      if (!isDesktop || !stage || !step) return 0
      const a = stage.getBoundingClientRect()
      const b = step.getBoundingClientRect()
      return b.left + b.width / 2 - (a.left + a.width / 2)
    },
    [isDesktop]
  )

  // --- Load the scene on demand ------------------------------------------
  React.useEffect(() => {
    if (reduceMotion || !nearView) return
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    let scene: ApproachScene | null = null
    void import("@/components/widgets/approach-scene")
      .then(({ createApproachScene }) => {
        if (cancelled) return
        scene = createApproachScene(canvas)
        if (!scene) {
          setSceneState("failed")
          return
        }
        scene.attach({ goal: goalRef.current, layers: layerRefs.current })
        sceneRef.current = scene
        setSceneState("ready")
      })
      .catch(() => {
        if (!cancelled) setSceneState("failed")
      })
    return () => {
      cancelled = true
      scene?.dispose()
      sceneRef.current = null
    }
  }, [reduceMotion, nearView])

  // --- Drive the scene -----------------------------------------------------
  const firstStep = React.useRef(true)
  React.useEffect(() => {
    if (sceneState !== "ready") return
    sceneRef.current?.setStep(active, offsetFor(active), firstStep.current)
    firstStep.current = false
  }, [active, sceneState, offsetFor])

  React.useEffect(() => {
    if (sceneState !== "ready") return
    const scene = sceneRef.current
    const stage = stageRef.current
    if (!scene || !stage) return
    const sync = (): void => {
      scene.resize()
      scene.setStep(activeRef.current, offsetFor(activeRef.current), true)
      const left = stage.getBoundingClientRect().left
      setStations(
        isDesktop
          ? stepRefs.current.map((el) => {
              const rect = el?.getBoundingClientRect()
              return rect ? rect.left + rect.width / 2 - left : 0
            })
          : []
      )
    }
    const ro = new ResizeObserver(sync)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [sceneState, offsetFor, isDesktop])

  // Render only while the section is on screen and the tab is visible.
  React.useEffect(() => {
    if (sceneState !== "ready") return
    const scene = sceneRef.current
    if (!scene) return
    const sync = (): void => {
      if (inView && !document.hidden) scene.start()
      else scene.stop()
    }
    sync()
    document.addEventListener("visibilitychange", sync)
    return () => {
      document.removeEventListener("visibilitychange", sync)
      scene.stop()
    }
  }, [sceneState, inView])

  // --- Auto-advance (md and up) -------------------------------------------
  React.useEffect(() => {
    if (!autoplay) return
    const id = window.setTimeout(() => {
      setActive((i) => (i + 1) % APPROACH_STEPS.length)
      setCycle((c) => c + 1)
    }, DWELL_MS)
    return () => window.clearTimeout(id)
  }, [autoplay, active, cycle])

  // --- Scroll-driven (phones) ---------------------------------------------
  React.useEffect(() => {
    if (!staged || !isPhone) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const index = stepRefs.current.indexOf(entry.target as HTMLLIElement)
          if (index >= 0) setActive(index)
        }
      },
      // A thin band a little below the sticky stage.
      { rootMargin: "-55% 0px -40% 0px" }
    )
    stepRefs.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [staged, isPhone])

  const select = (index: number): void => {
    setActive(index)
    setCycle((c) => c + 1)
  }

  return (
    <section
      ref={sectionRef}
      id="process"
      aria-labelledby="appr-h"
      className="section-band"
    >
      <SectionShell>
        <SectionHead
          stacked
          numeral="03"
          label={t("Approach")}
          aside={t("How I work")}
          titleId="appr-h"
          title={t("Four moves, in order. Most of the work is removing things before adding them.")}
        />

        {staged ? (
          <div
            ref={stageRef}
            className={cn(
              "pointer-events-none relative z-10 h-[230px] transition-opacity duration-700 sm:h-[250px] lg:h-[280px]",
              // Phones: stay in view under the header while the steps scroll by.
              "max-md:sticky max-md:top-16 max-md:bg-gradient-to-b max-md:from-canvas max-md:from-80% max-md:to-canvas/0",
              sceneState === "ready" ? "opacity-100" : "opacity-0"
            )}
          >
            <canvas
              ref={canvasRef}
              aria-hidden
              className="absolute inset-0 size-full"
            />

            {/* Callouts — positioned every frame by the scene. */}
            <div
              ref={goalRef}
              aria-hidden
              className="absolute top-0 left-0 will-change-transform"
            >
              <div className="flex -translate-x-1/2 -translate-y-full flex-col items-center">
                <span className="rounded-full border border-primary/30 bg-canvas px-2 py-0.5 font-mono text-[9.5px] tracking-[0.14em] text-primary uppercase">
                  {t("Goal")}
                </span>
                <span className="h-4 w-px bg-primary/50" />
              </div>
            </div>
            {LAYERS.map((name, index) => (
              <div
                key={name}
                ref={(el) => {
                  layerRefs.current[index] = el
                }}
                aria-hidden
                className="absolute top-0 left-0 opacity-0 will-change-transform"
              >
                <div className="flex -translate-y-1/2 items-center gap-2">
                  <span className="h-px w-5 bg-hairline-strong" />
                  <span className="font-mono text-[9.5px] tracking-[0.14em] whitespace-nowrap text-muted-ink uppercase">
                    {t(name)}
                  </span>
                </div>
              </div>
            ))}

            {/* Readout: which step, and what the shape means. */}
            <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-4 font-mono text-[11px] tracking-[0.06em] text-muted-ink max-md:top-3">
              <p className="flex min-w-0 items-center gap-2.5">
                <span className="shrink-0 tabular-nums">
                  <span className="text-ink">0{active + 1}</span> / 0
                  {APPROACH_STEPS.length}
                </span>
                <span aria-hidden className="h-px w-5 shrink-0 bg-hairline-strong" />
                <motion.span
                  key={active}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: REVEAL_EASE }}
                  className="truncate text-ink"
                >
                  {t(CAPTIONS[active])}
                </motion.span>
              </p>
              {!isPhone ? (
                <button
                  type="button"
                  aria-pressed={paused}
                  onClick={() => {
                    setPaused((value) => !value)
                    setCycle((c) => c + 1)
                  }}
                  className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-surface-card px-2.5 py-1 text-ink transition-colors hover:border-hairline-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {paused ? (
                    <PlayIcon size={11} weight="fill" aria-hidden />
                  ) : (
                    <PauseIcon size={11} weight="fill" aria-hidden />
                  )}
                  {paused ? t("Play") : t("Pause")}
                </button>
              ) : null}
            </div>

            {/* Stations: one dot per step on the rule below (desktop). */}
            {stations.map((x, index) => (
              <span
                key={index}
                aria-hidden
                style={{ left: x }}
                className={cn(
                  "absolute bottom-0 size-[7px] -translate-x-1/2 translate-y-1/2 rounded-full ring-4 ring-canvas transition-colors duration-500",
                  index === active
                    ? "bg-primary"
                    : index < active
                      ? "bg-ink"
                      : "bg-hairline-strong"
                )}
              />
            ))}
          </div>
        ) : null}

        <RevealGroup
          as="ol"
          className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4"
          onPointerLeave={() => setHeld(false)}
        >
          <motion.span
            aria-hidden
            variants={reduceMotion ? undefined : drawRule}
            className="pointer-events-none absolute inset-x-0 top-0 h-px origin-left bg-hairline"
          />
          {APPROACH_STEPS.map((step, index) => {
            const isActive = staged && index === active
            return (
              <Reveal
                as="li"
                key={step.t}
                ref={(el: HTMLElement | null) => {
                  stepRefs.current[index] = el as HTMLLIElement | null
                }}
                aria-current={isActive ? "step" : undefined}
                onPointerEnter={(event: React.PointerEvent) => {
                  if (!staged || event.pointerType !== "mouse") return
                  setHeld(true)
                  select(index)
                }}
                onClick={() => {
                  if (staged) select(index)
                }}
                className={cn(
                  "group relative flex flex-col gap-3.5 border-b border-hairline px-6 py-7 transition-colors duration-500 last:border-b-0 hover:bg-surface-card md:border-b-0 lg:border-r lg:last:border-r-0 md:[&:nth-child(1)]:border-b lg:[&:nth-child(1)]:border-b-0 md:[&:nth-child(2)]:border-b lg:[&:nth-child(2)]:border-b-0 md:[&:nth-child(odd)]:border-r md:[&:nth-child(odd)]:border-hairline lg:[&:nth-child(odd)]:border-r",
                  isActive && "bg-surface-card"
                )}
              >
                {staged ? (
                  // Countdown: fills over the dwell while auto-advancing, and
                  // simply stays full while the step is held or scroll-driven.
                  <span
                    aria-hidden
                    key={isActive && autoplay ? `run-${cycle}` : "rest"}
                    style={
                      isActive && autoplay
                        ? { animation: `approach-fill ${DWELL_MS}ms linear both` }
                        : undefined
                    }
                    className={cn(
                      "absolute top-0 left-0 h-px origin-left bg-ink",
                      isActive
                        ? autoplay
                          ? "w-full"
                          : "w-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        : "w-6 transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    )}
                  />
                ) : (
                  <span
                    aria-hidden
                    className="absolute top-0 left-0 h-px w-6 bg-ink transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:w-full motion-reduce:transition-none"
                  />
                )}
                <span
                  className={cn(
                    "eyebrow transition-colors duration-500",
                    isActive ? "text-primary" : "text-muted-ink"
                  )}
                >
                  {step.k}
                </span>
                <h3 className="text-lg leading-[1.25] font-medium tracking-[-0.01em]">
                  {t(step.t)}
                </h3>
                <p
                  className={cn(
                    "text-sm leading-[1.55] transition-colors duration-500",
                    isActive ? "text-ink" : "text-body"
                  )}
                >
                  {t(step.d)}
                </p>
              </Reveal>
            )
          })}
        </RevealGroup>
      </SectionShell>
    </section>
  )
}
