"use client"

import * as React from "react"
import { AnimatePresence, motion, useInView } from "motion/react"
import {
  AppWindowIcon,
  ArrowCounterClockwiseIcon,
  BracketsCurlyIcon,
  CheckIcon,
  CubeIcon,
  DatabaseIcon,
  FlowArrowIcon,
  LightningIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
  SparkleIcon,
  type Icon,
} from "@phosphor-icons/react"

import { Reveal, RevealGroup } from "@/components/reveal"
import { SectionHead, SectionShell } from "@/components/section-shell"
import { useLanguage } from "@/components/language-provider"
import { LARAVEL_PANES, STACK_PANES } from "@/lib/content"
import { REVEAL_EASE } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { useReducedMotion } from "@/lib/use-reduced-motion"

/*
 * Stack as a workflow canvas (Dapta / n8n style).
 *
 * Nodes sit on a dotted canvas; an SVG layer draws bezier edges between them,
 * measured from the real DOM so it follows any breakpoint. A "run" walks the
 * graph step by step: each node goes idle → running → done, its edges light
 * up and particles flow along them. The run loops while the canvas is on
 * screen and pauses off-screen. Reduced motion → everything is shown "done",
 * with no travelling particles.
 *
 * The section holds more than one flow (FLOWS); the toolbar tabs switch
 * between them and each one runs on the same canvas.
 */

type NodeState = "idle" | "running" | "done"

type FlowNode = {
  id: string
  kind: "trigger" | "step" | "output"
  title: string
  subtitle: string
  icon: Icon
  items: readonly (readonly [string, string])[]
  step: number
  ms: number
  /** Grid placement on desktop. */
  area: string
}

type Items = readonly (readonly [string, string])[]

type FlowDef = {
  id: string
  /** File name shown on the toolbar tab. */
  file: string
  trigger: { title: string; items: Items; ms: number }
  panes: readonly { title: string; items: Items }[]
  /** Icon + fake timing per pane, by position. */
  paneMeta: readonly { icon: Icon; ms: number }[]
  output: { title: string; items: Items; ms: number }
}

type Flow = {
  id: string
  file: string
  nodes: readonly FlowNode[]
  edgesDesktop: readonly [string, string][]
  edgesMobile: readonly [string, string][]
  toolCount: number
}

// Desktop grid slot + run step for each pane, by position.
const PANE_SLOTS = [
  { area: "lg:col-start-2 lg:row-start-1", step: 1 },
  { area: "lg:col-start-2 lg:row-start-2", step: 1 },
  { area: "lg:col-start-3 lg:row-start-1", step: 2 },
  { area: "lg:col-start-3 lg:row-start-2", step: 2 },
] as const

const LAST_STEP = 3

// Desktop graph: the trigger fans out, two parallel branches, then fan-in.
const EDGES_DESKTOP: readonly [string, string][] = [
  ["trigger", "pane-0"],
  ["trigger", "pane-1"],
  ["pane-0", "pane-2"],
  ["pane-1", "pane-2"],
  ["pane-1", "pane-3"],
  ["pane-2", "output"],
  ["pane-3", "output"],
]

function buildFlow(def: FlowDef): Flow {
  const nodes: FlowNode[] = [
    {
      id: "trigger",
      kind: "trigger",
      title: def.trigger.title,
      subtitle: "Trigger",
      icon: LightningIcon,
      items: def.trigger.items,
      step: 0,
      ms: def.trigger.ms,
      area: "lg:col-start-1 lg:row-span-2 lg:self-center",
    },
    ...def.panes.map((pane, i): FlowNode => {
      const meta = def.paneMeta[i]
      const slot = PANE_SLOTS[i]
      return {
        id: `pane-${i}`,
        kind: "step",
        title: pane.title,
        subtitle: `Node 0${i + 1}`,
        icon: meta?.icon ?? CubeIcon,
        items: pane.items,
        step: slot?.step ?? 1,
        ms: meta?.ms ?? 300,
        area: slot?.area ?? "",
      }
    }),
    {
      id: "output",
      kind: "output",
      title: def.output.title,
      subtitle: "Output",
      icon: RocketLaunchIcon,
      items: def.output.items,
      step: LAST_STEP,
      ms: def.output.ms,
      area: "lg:col-start-4 lg:row-span-2 lg:self-center",
    },
  ]
  return {
    id: def.id,
    file: def.file,
    nodes,
    edgesDesktop: EDGES_DESKTOP,
    // Mobile: a straight vertical chain.
    edgesMobile: nodes
      .slice(1)
      .map((n, i) => [nodes[i].id, n.id] as [string, string]),
    toolCount: def.panes.reduce((n, pane) => n + pane.items.length, 0),
  }
}

const FLOWS: readonly Flow[] = [
  buildFlow({
    id: "stack",
    file: "stack.workflow",
    trigger: {
      title: "New idea",
      items: [
        ["Product brief", "input"],
        ["Business goal", "input"],
      ],
      ms: 96,
    },
    panes: STACK_PANES,
    paneMeta: [
      { icon: AppWindowIcon, ms: 412 },
      { icon: DatabaseIcon, ms: 538 },
      { icon: SparkleIcon, ms: 691 },
      { icon: CubeIcon, ms: 274 },
    ],
    output: {
      title: "Production",
      items: [
        ["Deployed", "edge"],
        ["Monitored", "24/7"],
      ],
      ms: 128,
    },
  }),
  buildFlow({
    id: "laravel",
    file: "laravel.workflow",
    trigger: {
      title: "New resource",
      items: [
        ["Domain model", "input"],
        ["API contract", "input"],
      ],
      ms: 84,
    },
    panes: LARAVEL_PANES,
    paneMeta: [
      { icon: BracketsCurlyIcon, ms: 368 },
      { icon: DatabaseIcon, ms: 497 },
      { icon: ShieldCheckIcon, ms: 322 },
      { icon: CubeIcon, ms: 291 },
    ],
    output: {
      title: "Production API",
      items: [
        ["Documented", "openapi"],
        ["Monitored", "24/7"],
      ],
      ms: 117,
    },
  }),
]

const STEP_MS = 1100
const HOLD_MS = 3200

type EdgePath = { key: string; from: string; to: string; d: string }

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = React.useState(false)
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)")
    const sync = (): void => setDesktop(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])
  return desktop
}

type WorkflowCanvasProps = {
  flow: Flow
  /** Flow switcher rendered in the toolbar. */
  tabs: React.ReactNode
}

function WorkflowCanvas({ flow, tabs }: WorkflowCanvasProps): React.ReactElement {
  const { t } = useLanguage()
  const reduceMotion = useReducedMotion() ?? false
  const isDesktop = useIsDesktop()

  const canvasRef = React.useRef<HTMLDivElement>(null)
  const nodeRefs = React.useRef<Record<string, HTMLDivElement | null>>({})
  const inView = useInView(canvasRef, { margin: "-120px" })

  // -1 = not started; 0..LAST_STEP = step currently running; LAST_STEP+1 = finished.
  const [step, setStep] = React.useState(-1)
  const [runId, setRunId] = React.useState(1)
  const [paths, setPaths] = React.useState<EdgePath[]>([])
  const [size, setSize] = React.useState({ w: 0, h: 0 })

  const edges = isDesktop ? flow.edgesDesktop : flow.edgesMobile
  const activeStep = reduceMotion ? LAST_STEP + 1 : step

  // --- Run loop ----------------------------------------------------------
  React.useEffect(() => {
    if (reduceMotion || !inView) return
    const delay = step === -1 ? 350 : step > LAST_STEP ? HOLD_MS : STEP_MS
    const id = window.setTimeout(() => {
      if (step > LAST_STEP) {
        setRunId((r) => r + 1)
        setStep(0)
      } else {
        setStep(step + 1)
      }
    }, delay)
    return () => window.clearTimeout(id)
  }, [step, inView, reduceMotion])

  const replay = (): void => {
    setRunId((r) => r + 1)
    setStep(0)
  }

  // --- Edge geometry, measured from the DOM --------------------------------
  React.useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const measure = (): void => {
      const base = canvas.getBoundingClientRect()
      const rect = (id: string): DOMRect | null =>
        nodeRefs.current[id]?.getBoundingClientRect() ?? null

      const next: EdgePath[] = []
      for (const [from, to] of edges) {
        const a = rect(from)
        const b = rect(to)
        if (!a || !b) continue
        let d: string
        if (isDesktop) {
          const x1 = a.right - base.left
          const y1 = a.top + a.height / 2 - base.top
          const x2 = b.left - base.left
          const y2 = b.top + b.height / 2 - base.top
          const c = Math.max(28, (x2 - x1) * 0.55)
          d = `M ${x1} ${y1} C ${x1 + c} ${y1}, ${x2 - c} ${y2}, ${x2} ${y2}`
        } else {
          const x1 = a.left + a.width / 2 - base.left
          const y1 = a.bottom - base.top
          const x2 = b.left + b.width / 2 - base.left
          const y2 = b.top - base.top
          const c = (y2 - y1) * 0.5
          d = `M ${x1} ${y1} C ${x1} ${y1 + c}, ${x2} ${y2 - c}, ${x2} ${y2}`
        }
        next.push({ key: `${from}->${to}`, from, to, d })
      }
      setPaths(next)
      setSize({ w: base.width, h: base.height })
    }

    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(canvas)
    Object.values(nodeRefs.current).forEach((el) => el && ro.observe(el))
    return () => ro.disconnect()
  }, [edges, isDesktop])

  const stateOf = (node: FlowNode): NodeState => {
    if (activeStep > node.step) return "done"
    if (activeStep === node.step) return "running"
    return "idle"
  }
  const stepOf = (id: string): number => flow.nodes.find((n) => n.id === id)?.step ?? 0

  const finished = activeStep > LAST_STEP
  const running = activeStep >= 0 && !finished
  const totalMs = flow.nodes.reduce((sum, n) => sum + n.ms, 0) + (runId % 5) * 13

  return (
    <div className="overflow-hidden rounded-xl border border-hairline bg-surface-card shadow-[0_1px_0_rgba(38,37,30,0.04),0_24px_48px_-32px_rgba(38,37,30,0.25)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-hairline bg-canvas-soft px-4 py-3 font-mono text-[11px] text-muted-ink">
        <span className="flex size-6 items-center justify-center rounded-md bg-ink text-canvas" aria-hidden>
          <FlowArrowIcon size={14} weight="bold" />
        </span>
        <span className="text-muted-soft tracking-[0.04em]">~/metadatape.com /</span>
        {tabs}

        <div className="ml-auto flex items-center gap-2">
          <span
            aria-live="polite"
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition-colors duration-300",
              finished
                ? "border-success/30 bg-success/10 text-success"
                : running
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-hairline bg-surface-card text-muted-ink"
            )}
          >
            <span className="relative flex size-1.5">
              {running && !reduceMotion ? (
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-70" />
              ) : null}
              <span
                className={cn(
                  "relative inline-flex size-1.5 rounded-full",
                  finished ? "bg-success" : running ? "bg-primary" : "bg-hairline-strong"
                )}
              />
            </span>
            {finished
              ? `${t("Completed")} · ${(totalMs / 1000).toFixed(2)}s`
              : running
                ? `${t("Running")} · ${activeStep + 1}/${LAST_STEP + 1}`
                : t("Idle")}
          </span>
          {!reduceMotion ? (
            <button
              type="button"
              onClick={replay}
              className="flex items-center gap-1.5 rounded-full border border-hairline bg-surface-card px-2.5 py-1 text-ink transition-colors hover:border-hairline-strong hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ArrowCounterClockwiseIcon size={12} weight="bold" aria-hidden />
              {t("Run again")}
            </button>
          ) : null}
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={canvasRef}
        className="relative bg-canvas p-5 sm:p-8"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, var(--hairline-strong) 1px, transparent 0)",
          backgroundSize: "18px 18px",
        }}
      >
        {/* Edges */}
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-visible"
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w || 1} ${size.h || 1}`}
        >
          <defs>
            <linearGradient id={`flow-grad-${flow.id}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.15" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.9" />
            </linearGradient>
          </defs>
          {paths.map((p, i) => {
            const srcStep = stepOf(p.from)
            const live = activeStep > srcStep
            return (
              <g key={p.key}>
                <path
                  d={p.d}
                  fill="none"
                  stroke="var(--hairline-strong)"
                  strokeWidth={1.5}
                  strokeDasharray="4 5"
                />
                <motion.path
                  key={`${p.key}-${runId}`}
                  d={p.d}
                  fill="none"
                  stroke={finished ? "var(--success)" : "var(--primary)"}
                  strokeOpacity={finished ? 0.55 : 0.85}
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  initial={reduceMotion ? false : { pathLength: 0 }}
                  animate={{ pathLength: live ? 1 : 0 }}
                  transition={{ duration: 0.6, ease: REVEAL_EASE }}
                  style={{ transition: "stroke 400ms ease, stroke-opacity 400ms ease" }}
                />
                {live && !reduceMotion ? (
                  <>
                    {[0, 1].map((k) => (
                      <circle key={k} r={k === 0 ? 3.5 : 2.5} fill={finished ? "var(--success)" : "var(--primary)"}>
                        <animateMotion
                          dur={`${1.6 + (i % 3) * 0.2}s`}
                          begin={`${k * 0.8}s`}
                          repeatCount="indefinite"
                          path={p.d}
                          keyPoints="0;1"
                          keyTimes="0;1"
                          calcMode="spline"
                          keySplines="0.45 0 0.55 1"
                        />
                        <animate
                          attributeName="opacity"
                          values="0;1;1;0"
                          keyTimes="0;0.1;0.85;1"
                          dur={`${1.6 + (i % 3) * 0.2}s`}
                          begin={`${k * 0.8}s`}
                          repeatCount="indefinite"
                        />
                      </circle>
                    ))}
                  </>
                ) : null}
              </g>
            )
          })}
        </svg>

        {/* Nodes */}
        <div className="relative grid grid-cols-1 gap-10 sm:mx-auto sm:max-w-[420px] lg:mx-0 lg:max-w-none lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.72fr)] lg:grid-rows-[auto_auto] lg:gap-x-14 lg:gap-y-8">
          {flow.nodes.map((node) => (
            <WorkflowNode
              key={node.id}
              node={node}
              state={stateOf(node)}
              runId={runId}
              reduceMotion={reduceMotion}
              t={t}
              ref={(el) => {
                nodeRefs.current[node.id] = el
              }}
            />
          ))}
        </div>
      </div>

      {/* Footer / run log */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-hairline bg-canvas-soft px-4 py-2.5 font-mono text-[10.5px] tracking-[0.06em] text-muted-ink uppercase">
        <span>
          {t("Run")} #{String(runId).padStart(3, "0")}
        </span>
        <span>
          {flow.nodes.length} {t("nodes")}
        </span>
        <span>
          {flow.toolCount} {t("tools")}
        </span>
        <span className="ml-auto hidden items-center gap-2 sm:flex" aria-hidden>
          <span className="rounded border border-hairline px-1.5">−</span>
          100%
          <span className="rounded border border-hairline px-1.5">+</span>
        </span>
      </div>
    </div>
  )
}

export function Stack(): React.ReactElement {
  const { t } = useLanguage()
  const [flowId, setFlowId] = React.useState(FLOWS[0].id)
  const flow = FLOWS.find((f) => f.id === flowId) ?? FLOWS[0]

  const tabs = (
    <div role="group" aria-label={t("Workflow")} className="flex items-center gap-1">
      {FLOWS.map((f) => {
        const active = f.id === flow.id
        return (
          <button
            key={f.id}
            type="button"
            aria-pressed={active}
            onClick={() => setFlowId(f.id)}
            className={cn(
              "rounded-md border px-2 py-1 tracking-[0.04em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              active
                ? "border-hairline-strong bg-surface-card text-ink"
                : "border-transparent text-muted-ink hover:border-hairline hover:text-ink"
            )}
          >
            {f.file}
          </button>
        )
      })}
    </div>
  )

  return (
    <section id="stack" aria-labelledby="stack-h" className="section-band">
      <SectionShell>
        <SectionHead
          stacked
          numeral="04"
          label={t("Stack")}
          aside={t("Tools / 2026")}
          titleId="stack-h"
          title={t("A small, durable toolchain I trust to take an idea all the way to production.")}
        />

        <RevealGroup className="flex flex-col gap-10">
          <Reveal className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
            <h3 className="text-[1.625rem] tracking-[-0.0125em] lg:col-span-5">
              {t("A boring stack, on purpose.")}
            </h3>
            <p className="max-w-[52ch] text-[15px] leading-[1.6] text-body lg:col-span-7">
              {t("Stable defaults, opinionated where it matters, and replaceable where it doesn't. The result is a product that ships faster the second time and the tenth time.")}
            </p>
          </Reveal>

          <Reveal>

            {/* Keyed by flow: switching tabs remounts the canvas and starts a fresh run. */}
            <WorkflowCanvas key={flow.id} flow={flow} tabs={tabs} />
          </Reveal>
        </RevealGroup>
      </SectionShell>
    </section>
  )
}

type WorkflowNodeProps = {
  node: FlowNode
  state: NodeState
  runId: number
  reduceMotion: boolean
  t: (v: string) => string
  ref: React.Ref<HTMLDivElement>
}

function WorkflowNode({ node, state, runId, reduceMotion, t, ref }: WorkflowNodeProps): React.ReactElement {
  const Icon = node.icon
  const accent =
    node.kind === "trigger" ? "bg-ink text-canvas" : node.kind === "output" ? "bg-success text-white" : "bg-primary/10 text-primary"

  return (
    <motion.div
      ref={ref}
      animate={!reduceMotion && state === "running" ? { y: -3 } : { y: 0 }}
      transition={{ duration: 0.35, ease: REVEAL_EASE }}
      className={cn(
        "group/node relative flex flex-col rounded-lg border bg-surface-card transition-[border-color,box-shadow,opacity] duration-300",
        node.area,
        state === "running" &&
          "border-primary shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_14%,transparent),0_12px_32px_-12px_color-mix(in_srgb,var(--primary)_45%,transparent)]",
        state === "done" && "border-hairline-strong shadow-[0_8px_24px_-18px_rgba(38,37,30,0.35)]",
        state === "idle" && "border-hairline opacity-70",
        "hover:opacity-100"
      )}
    >
      {/* Ports */}
      {node.kind !== "trigger" ? <Port className="-top-1 left-1/2 -translate-x-1/2 lg:top-1/2 lg:-left-1 lg:-translate-x-0 lg:-translate-y-1/2" state={state} /> : null}
      {node.kind !== "output" ? <Port className="-bottom-1 left-1/2 -translate-x-1/2 lg:top-1/2 lg:bottom-auto lg:left-auto lg:-right-1 lg:translate-x-0 lg:-translate-y-1/2" state={state} /> : null}

      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-hairline-soft px-3.5 py-3">
        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", accent)}>
          <Icon size={15} weight="bold" aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="font-mono text-[9.5px] tracking-[0.12em] text-muted-ink uppercase">{t(node.subtitle)}</div>
          <div className="truncate text-[14px] leading-tight text-ink">{t(node.title)}</div>
        </div>
        <span className="ml-auto flex size-5 shrink-0 items-center justify-center">
          <AnimatePresence mode="wait" initial={false}>
            {state === "running" ? (
              <motion.span
                key="spin"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                className="size-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
              />
            ) : state === "done" ? (
              <motion.span
                key="done"
                initial={reduceMotion ? false : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
                className="flex size-4 items-center justify-center rounded-full bg-success text-white"
              >
                <CheckIcon size={10} weight="bold" aria-hidden />
              </motion.span>
            ) : (
              <motion.span key="idle" className="size-1.5 rounded-full bg-hairline-strong" />
            )}
          </AnimatePresence>
        </span>
      </div>

      {/* Items */}
      <ul className="flex flex-1 flex-col gap-1.5 px-3.5 py-3">
        {node.items.map(([name, tag], i) => (
          <li key={name} className="flex items-center gap-2 font-mono text-[12.5px] text-ink">
            <span className="relative flex size-1.5 shrink-0">
              <span className="absolute inset-0 rounded-full bg-hairline-strong" />
              {state !== "idle" ? (
                <motion.span
                  key={`${runId}-${state}`}
                  className={cn("absolute inset-0 rounded-full", state === "done" ? "bg-success" : "bg-primary")}
                  initial={reduceMotion || state === "done" ? false : { scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: state === "running" ? 0.12 + i * 0.14 : 0, duration: 0.25 }}
                />
              ) : null}
            </span>
            <span className="truncate">{name}</span>
            <span className="ml-auto shrink-0 text-[9.5px] tracking-[0.08em] text-muted-ink uppercase">{t(tag)}</span>
          </li>
        ))}
      </ul>

      {/* Progress bar + timing */}
      <div className="relative h-[3px] overflow-hidden rounded-b-lg bg-hairline-soft">
        {state !== "idle" ? (
          <motion.span
            key={`${runId}-bar`}
            className={cn("absolute inset-y-0 left-0 w-full origin-left", state === "done" ? "bg-success/70" : "bg-primary")}
            initial={reduceMotion ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.95, ease: "easeInOut" }}
          />
        ) : null}
      </div>
      <AnimatePresence>
        {state === "done" ? (
          <motion.span
            initial={reduceMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute -bottom-5 right-1 font-mono text-[9.5px] tracking-[0.06em] text-muted-soft"
          >
            {node.ms}ms
          </motion.span>
        ) : null}
      </AnimatePresence>
    </motion.div>
  )
}

function Port({ className, state }: { className: string; state: NodeState }): React.ReactElement {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute z-10 size-2 rounded-full border-2 bg-surface-card transition-colors duration-300",
        state === "running" ? "border-primary" : state === "done" ? "border-success" : "border-hairline-strong",
        className
      )}
    />
  )
}
