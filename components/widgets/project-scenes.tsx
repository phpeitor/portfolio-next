"use client"

import * as React from "react"
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react"
import {
  ArrowUpRightIcon,
  ArrowsLeftRightIcon,
  ChartBarIcon,
  ChartLineIcon,
  ChartPieSliceIcon,
  CheckCircleIcon,
  DatabaseIcon,
  DownloadSimpleIcon,
  HandbagIcon,
  HeadphonesIcon,
  ImagesIcon,
  LampIcon,
  MagnifyingGlassIcon,
  MapTrifoldIcon,
  PackageIcon,
  ShoppingCartSimpleIcon,
  SneakerIcon,
  StorefrontIcon,
  TShirtIcon,
  TrendUpIcon,
  TruckIcon,
  WatchIcon,
  WrenchIcon,
  type Icon,
} from "@phosphor-icons/react"

import { REVEAL_EASE } from "@/lib/motion"
import { cn } from "@/lib/utils"

/*
 * Coded project scenes.
 *
 * Each project card shows a small interface drawn in code instead of a
 * screenshot: a window tilted in 3D with a couple of chips floating in front
 * of it. The scene plays its entrance when its card becomes the active slide,
 * leans toward the pointer, and drifts slowly while on screen. Everything is
 * laid out on a fixed 400px stage and scaled to the card, so proportions hold
 * at any size. Reduced motion → the finished scene, flat and still.
 *
 * The figures in the scenes are illustrative, not project metrics.
 */

export type SceneId = "dataset" | "quotes" | "dashboard" | "store" | "gallery"

const STAGE = 400

// --- Shared entrance variants; `custom` is the element's place in the cascade.
const rise: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, delay: 0.15 + i * 0.07, ease: REVEAL_EASE },
  }),
}

const pop: Variants = {
  hidden: { opacity: 0, scale: 0.82 },
  show: (i: number = 0) => ({
    opacity: 1,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 320,
      damping: 22,
      delay: 0.2 + i * 0.07,
    },
  }),
}

const growY: Variants = {
  hidden: { scaleY: 0 },
  show: (i: number = 0) => ({
    scaleY: 1,
    transition: { duration: 0.6, delay: 0.3 + i * 0.06, ease: REVEAL_EASE },
  }),
}

const growX: Variants = {
  hidden: { scaleX: 0 },
  show: (i: number = 0) => ({
    scaleX: 1,
    transition: { duration: 0.7, delay: 0.3 + i * 0.07, ease: REVEAL_EASE },
  }),
}

const draw: Variants = {
  hidden: { pathLength: 0, opacity: 0 },
  show: (i: number = 0) => ({
    pathLength: 1,
    opacity: 1,
    transition: { duration: 0.9, delay: 0.55 + i * 0.1, ease: "easeInOut" },
  }),
}

const fade: Variants = {
  hidden: { opacity: 0 },
  show: (i: number = 0) => ({
    opacity: 1,
    transition: { duration: 0.6, delay: 0.5 + i * 0.1 },
  }),
}

type SceneProps = { play: boolean; still: boolean }

type ProjectSceneProps = {
  scene: SceneId
  /** True while this project's card is the active slide. */
  play: boolean
  reduceMotion: boolean | null
  /** Text alternative describing the illustration. */
  label: string
  className?: string
}

export function ProjectScene({
  scene,
  play,
  reduceMotion,
  label,
  className,
}: ProjectSceneProps): React.ReactElement {
  const still = reduceMotion ?? false
  const frameRef = React.useRef<HTMLDivElement>(null)
  const [scale, setScale] = React.useState(1)
  const inView = useInView(frameRef, { margin: "-60px" })

  // Fit the fixed-size stage to the card.
  React.useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const ro = new ResizeObserver(([entry]) => {
      setScale(entry.contentRect.width / STAGE)
    })
    ro.observe(frame)
    return () => ro.disconnect()
  }, [])

  // Pointer position over the card, -1..1 on each axis; the window leans
  // toward it. Resting pose is a fixed three-quarter tilt.
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const spring = { stiffness: 120, damping: 18, mass: 0.6 }
  const rotateY = useSpring(useTransform(px, [-1, 1], [-24, -6]), spring)
  const rotateX = useSpring(useTransform(py, [-1, 1], [17, 3]), spring)

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (still || event.pointerType !== "mouse") return
    const rect = event.currentTarget.getBoundingClientRect()
    px.set(((event.clientX - rect.left) / rect.width) * 2 - 1)
    py.set(((event.clientY - rect.top) / rect.height) * 2 - 1)
  }
  const onPointerLeave = (): void => {
    px.set(0)
    py.set(0)
  }

  const Scene = SCENES[scene]

  return (
    <div
      ref={frameRef}
      role="img"
      aria-label={label}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={cn("relative h-full w-full overflow-hidden bg-canvas", className)}
      style={{
        backgroundImage:
          "radial-gradient(circle at 1px 1px, var(--hairline-strong) 1px, transparent 0)",
        backgroundSize: "18px 18px",
      }}
    >
      <div
        aria-hidden
        className="absolute top-1/2 left-1/2"
        style={{
          width: STAGE,
          height: STAGE,
          marginLeft: -STAGE / 2,
          marginTop: -STAGE / 2,
          transform: `scale(${scale})`,
          perspective: 900,
        }}
      >
        <motion.div
          className="absolute inset-0"
          style={
            still
              ? undefined
              : { rotateX, rotateY, transformStyle: "preserve-3d" }
          }
          initial={still ? "show" : "hidden"}
          animate={still || play ? "show" : "hidden"}
        >
          <motion.div
            className="absolute inset-0"
            style={{ transformStyle: "preserve-3d" }}
            animate={
              play && inView && !still ? { y: [0, -7, 0] } : { y: 0 }
            }
            transition={
              play && inView && !still
                ? { duration: 6, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.4 }
            }
          >
            <Scene play={play} still={still} />
          </motion.div>
        </motion.div>
      </div>
    </div>
  )
}

// --- Building blocks --------------------------------------------------------

function Window({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}): React.ReactElement {
  return (
    <motion.div
      variants={pop}
      className="absolute flex flex-col overflow-hidden rounded-xl border border-hairline-strong bg-surface-card shadow-[0_34px_60px_-30px_rgba(38,37,30,0.5)]"
      style={{ left: 40, top: 58, width: 320, height: 286 }}
    >
      <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-hairline bg-canvas-soft px-3">
        <span className="size-2 rounded-full bg-hairline-strong" />
        <span className="size-2 rounded-full bg-hairline-strong" />
        <span className="size-2 rounded-full bg-hairline-strong" />
        <span className="ml-2 font-mono text-[10px] tracking-[0.04em] text-muted-ink">
          {title}
        </span>
      </div>
      <div className="relative flex-1 p-3">{children}</div>
    </motion.div>
  )
}

/** A chip that floats in front of the window (depth = translateZ in px). */
function Floating({
  left,
  top,
  depth = 60,
  order = 8,
  className,
  children,
}: {
  left: number
  top: number
  depth?: number
  order?: number
  className?: string
  children: React.ReactNode
}): React.ReactElement {
  return (
    <motion.div
      variants={pop}
      custom={order}
      className={cn(
        "absolute flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-card px-2.5 py-1.5 font-mono text-[10px] tracking-[0.04em] text-ink shadow-[0_18px_30px_-16px_rgba(38,37,30,0.55)]",
        className
      )}
      style={{ left, top, z: depth }}
    >
      {children}
    </motion.div>
  )
}

/** Placeholder line of text. */
function Bar({ w, className }: { w: number; className?: string }): React.ReactElement {
  return (
    <span
      className={cn("block h-1.5 rounded-full bg-hairline-strong/70", className)}
      style={{ width: w }}
    />
  )
}

/** Number that counts up when the scene plays. */
function CountUp({
  to,
  play,
  still,
  delay = 0.8,
  prefix = "",
  suffix = "",
}: SceneProps & {
  to: number
  delay?: number
  prefix?: string
  suffix?: string
}): React.ReactElement {
  const ref = React.useRef<HTMLSpanElement>(null)
  React.useEffect(() => {
    const node = ref.current
    if (!node) return
    const write = (value: number): void => {
      node.textContent = `${prefix}${Math.round(value).toLocaleString("en-US")}${suffix}`
    }
    if (still) return write(to)
    if (!play) return write(0)
    const controls = animate(0, to, {
      duration: 1.2,
      delay,
      ease: "easeOut",
      onUpdate: write,
    })
    return () => controls.stop()
  }, [to, play, still, delay, prefix, suffix])
  return (
    <span ref={ref} className="tabular-nums">
      {prefix}0{suffix}
    </span>
  )
}

// --- 01 · Dataset Report: pick a dataset, build a chart ---------------------

const CHART_TYPES: readonly [string, Icon][] = [
  ["Area", ChartLineIcon],
  ["Bar", ChartBarIcon],
  ["Pie", ChartPieSliceIcon],
  ["Map", MapTrifoldIcon],
]
const BARS = [38, 62, 49, 84, 70, 96, 78]

function DatasetScene(): React.ReactElement {
  return (
    <>
      <Window title="dataset / new-chart">
        <div className="flex h-full gap-3">
          <div className="flex w-[78px] shrink-0 flex-col gap-1.5">
            {CHART_TYPES.map(([name, TypeIcon], i) => (
              <motion.div
                key={name}
                variants={rise}
                custom={i}
                className={cn(
                  "flex h-7 items-center gap-1.5 rounded-md border px-2 font-mono text-[10px]",
                  i === 1
                    ? "border-ink bg-ink text-canvas"
                    : "border-hairline text-body"
                )}
              >
                <TypeIcon size={12} weight="bold" />
                {name}
              </motion.div>
            ))}
            <motion.div variants={rise} custom={5} className="mt-auto flex flex-col gap-1.5">
              <Bar w={62} />
              <Bar w={40} />
            </motion.div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col rounded-md border border-hairline p-2">
            <motion.div variants={rise} custom={2} className="flex items-center gap-2">
              <Bar w={54} className="bg-ink/70" />
              <span className="ml-auto size-1.5 rounded-full bg-primary" />
              <Bar w={22} />
            </motion.div>
            <svg viewBox="0 0 190 150" className="mt-2 w-full flex-1">
              {[30, 70, 110].map((y) => (
                <line
                  key={y}
                  x1="0"
                  x2="190"
                  y1={y}
                  y2={y}
                  stroke="var(--hairline)"
                  strokeDasharray="3 4"
                />
              ))}
              {BARS.map((h, i) => (
                <motion.rect
                  key={i}
                  variants={growY}
                  custom={i}
                  x={8 + i * 26}
                  y={146 - h * 1.3}
                  width={16}
                  height={h * 1.3}
                  rx={3}
                  fill={i === 5 ? "var(--primary)" : "var(--ink)"}
                  fillOpacity={i === 5 ? 1 : 0.14}
                  style={{ originY: 1 }}
                />
              ))}
              <motion.path
                variants={draw}
                d="M 16 104 C 34 84, 44 70, 68 80 S 104 36, 120 52 S 150 14, 172 22"
                fill="none"
                stroke="var(--primary)"
                strokeWidth={2}
                strokeLinecap="round"
              />
              <motion.circle variants={pop} custom={14} cx={172} cy={22} r={4} fill="var(--primary)" />
            </svg>
          </div>
        </div>
      </Window>

      <Floating left={268} top={34} order={9}>
        <DatabaseIcon size={13} weight="bold" className="text-primary" />
        SQL
        <span className="size-1.5 rounded-full bg-success" />
      </Floating>
      <Floating left={56} top={330} depth={80} order={11}>
        <DownloadSimpleIcon size={13} weight="bold" />
        Export · CSV
      </Floating>
    </>
  )
}

// --- 02 · Cotix360: a quote building up to its total ------------------------

const QUOTE_ROWS: readonly [Icon, number, number, string][] = [
  [PackageIcon, 96, 58, "1,240"],
  [WrenchIcon, 74, 44, "860"],
  [TruckIcon, 88, 36, "315"],
]

function QuotesScene({ play, still }: SceneProps): React.ReactElement {
  return (
    <>
      <Window title="cotix360 / quote">
        <div className="flex h-full flex-col">
          <motion.div variants={rise} className="flex items-center gap-2">
            <Bar w={70} className="bg-ink/70" />
            <span className="ml-auto rounded-full border border-hairline px-1.5 py-0.5 font-mono text-[9px] text-muted-ink">
              v3
            </span>
          </motion.div>

          <div className="mt-2.5 flex flex-col">
            {QUOTE_ROWS.map(([RowIcon, a, b, price], i) => (
              <motion.div
                key={price}
                variants={rise}
                custom={i + 1}
                className="flex items-center gap-2 border-b border-hairline-soft py-2"
              >
                <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <RowIcon size={13} weight="bold" />
                </span>
                <span className="flex flex-col gap-1.5">
                  <Bar w={a} className="bg-ink/55" />
                  <Bar w={b} />
                </span>
                <span className="ml-auto font-mono text-[11px] text-ink tabular-nums">
                  {price}
                </span>
              </motion.div>
            ))}
          </div>

          <motion.div variants={rise} custom={5} className="mt-3 flex items-center gap-2">
            <span className="font-mono text-[9.5px] tracking-[0.08em] text-muted-ink uppercase">
              Margin
            </span>
            <span className="relative h-1.5 flex-1 rounded-full bg-hairline">
              <motion.span
                variants={growX}
                custom={8}
                className="absolute inset-y-0 left-0 w-[64%] origin-left rounded-full bg-primary"
              />
            </span>
            <span className="font-mono text-[10px] text-ink">18%</span>
          </motion.div>

          <motion.div
            variants={rise}
            custom={6}
            className="mt-auto flex items-end justify-between border-t border-hairline pt-2.5"
          >
            <span className="font-mono text-[9.5px] tracking-[0.08em] text-muted-ink uppercase">
              Total
            </span>
            <span className="text-[20px] leading-none tracking-[-0.02em] text-ink">
              <CountUp to={2850} play={play} still={still} prefix="$ " />
            </span>
          </motion.div>
        </div>
      </Window>

      <Floating left={254} top={34} order={10}>
        USD
        <ArrowsLeftRightIcon size={12} weight="bold" className="text-primary" />
        PEN
      </Floating>
      <Floating left={56} top={330} depth={80} order={16} className="border-success/40 text-success">
        <CheckCircleIcon size={14} weight="fill" />
        Approved
      </Floating>
    </>
  )
}

// --- 03 · Xintra: KPI tiles, a trend line and a gauge -----------------------

const KPIS: readonly [number, string, string][] = [
  [316, "", ""],
  [84, "", "k"],
  [198, "", ""],
]

function DashboardScene({ play, still }: SceneProps): React.ReactElement {
  return (
    <>
      <Window title="xintra / sales">
        <div className="flex h-full flex-col gap-2.5">
          <div className="grid grid-cols-3 gap-2">
            {KPIS.map(([value, prefix, suffix], i) => (
              <motion.div
                key={i}
                variants={rise}
                custom={i}
                className="rounded-md border border-hairline p-2"
              >
                <Bar w={34} />
                <div className="mt-2 flex items-end justify-between">
                  <span className="text-[15px] leading-none tracking-[-0.02em] text-ink">
                    <CountUp
                      to={value}
                      play={play}
                      still={still}
                      delay={0.5 + i * 0.12}
                      prefix={prefix}
                      suffix={suffix}
                    />
                  </span>
                  <ArrowUpRightIcon
                    size={11}
                    weight="bold"
                    className={i === 1 ? "text-primary" : "text-success"}
                  />
                </div>
              </motion.div>
            ))}
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-[1.55fr_1fr] gap-2">
            <motion.div variants={rise} custom={3} className="flex flex-col rounded-md border border-hairline p-2">
              <Bar w={48} className="bg-ink/70" />
              <svg viewBox="0 0 160 96" className="mt-1.5 w-full flex-1" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="scene-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <motion.path
                  variants={fade}
                  custom={4}
                  d="M 0 78 C 20 70, 30 48, 50 56 S 82 30, 100 40 S 136 8, 160 16 L 160 96 L 0 96 Z"
                  fill="url(#scene-area)"
                />
                <motion.path
                  variants={draw}
                  d="M 0 78 C 20 70, 30 48, 50 56 S 82 30, 100 40 S 136 8, 160 16"
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <motion.path
                  variants={draw}
                  custom={2}
                  d="M 0 88 C 24 84, 40 70, 60 74 S 96 58, 116 62 S 144 44, 160 48"
                  fill="none"
                  stroke="var(--ink)"
                  strokeOpacity={0.3}
                  strokeWidth={1.5}
                  strokeDasharray="3 4"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </motion.div>

            <motion.div
              variants={rise}
              custom={4}
              className="relative flex items-center justify-center rounded-md border border-hairline"
            >
              <svg viewBox="0 0 80 80" className="size-[78px] -rotate-90">
                <circle cx="40" cy="40" r="30" fill="none" stroke="var(--hairline)" strokeWidth="8" />
                <motion.circle
                  cx="40"
                  cy="40"
                  r="30"
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  variants={{
                    hidden: { pathLength: 0 },
                    show: {
                      pathLength: 0.72,
                      transition: { duration: 1.1, delay: 0.7, ease: REVEAL_EASE },
                    },
                  }}
                />
              </svg>
              <span className="absolute text-[14px] tracking-[-0.02em] text-ink">
                <CountUp to={72} play={play} still={still} delay={0.7} suffix="%" />
              </span>
            </motion.div>
          </div>
        </div>
      </Window>

      <Floating left={262} top={34} order={10} className="border-success/40 text-success">
        <TrendUpIcon size={13} weight="bold" />
        +12%
      </Floating>
      <Floating left={56} top={330} depth={80} order={12}>
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-70" />
          <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
        </span>
        Live orders
      </Floating>
    </>
  )
}

// --- 04 · Marketo: a storefront grid and an add-to-cart ---------------------

const PRODUCTS: readonly [Icon, string][] = [
  [TShirtIcon, "bg-ink/[0.06] text-ink"],
  [SneakerIcon, "bg-primary/10 text-primary"],
  [HeadphonesIcon, "bg-success/10 text-success"],
  [WatchIcon, "bg-primary/10 text-primary"],
  [HandbagIcon, "bg-ink/[0.06] text-ink"],
  [LampIcon, "bg-success/10 text-success"],
]

function StoreScene(): React.ReactElement {
  return (
    <>
      <Window title="marketo / shop">
        <div className="flex h-full flex-col gap-2.5">
          <motion.div variants={rise} className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-md bg-ink text-canvas">
              <StorefrontIcon size={13} weight="bold" />
            </span>
            <span className="flex h-6 flex-1 items-center gap-1.5 rounded-full border border-hairline px-2 text-muted-ink">
              <MagnifyingGlassIcon size={11} weight="bold" />
              <Bar w={64} />
            </span>
            <span className="relative flex size-6 items-center justify-center text-ink">
              <ShoppingCartSimpleIcon size={15} weight="bold" />
              <motion.span
                variants={pop}
                custom={20}
                className="absolute -top-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-primary font-mono text-[8px] text-on-primary"
              >
                1
              </motion.span>
            </span>
          </motion.div>

          <div className="grid flex-1 grid-cols-3 gap-2">
            {PRODUCTS.map(([ProductIcon, tint], i) => (
              <motion.div
                key={i}
                variants={pop}
                custom={i + 1}
                className={cn(
                  "flex flex-col overflow-hidden rounded-md border bg-surface-card",
                  i === 1 ? "border-primary" : "border-hairline"
                )}
              >
                <span className={cn("flex flex-1 items-center justify-center", tint)}>
                  <ProductIcon size={26} weight="duotone" />
                </span>
                <span className="flex flex-col gap-1 p-1.5">
                  <Bar w={46} className="bg-ink/55" />
                  <Bar w={26} className={i === 1 ? "bg-primary" : undefined} />
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      </Window>

      <Floating
        left={150}
        top={196}
        depth={90}
        order={15}
        className="border-primary bg-primary text-on-primary"
      >
        <ShoppingCartSimpleIcon size={13} weight="bold" />
        Add to cart
      </Floating>
      <Floating left={248} top={34} order={10}>
        <StorefrontIcon size={13} weight="bold" className="text-primary" />
        Multi-vendor
      </Floating>
    </>
  )
}

// --- 05 · Pixitor: a client gallery with one photo lifted out ---------------

// Abstract "photos": a sky gradient with a sun and two ridgelines.
const PHOTOS: readonly [string, string, string][] = [
  ["#f8d9a8", "#f54e00", "#7a2a05"],
  ["#d6e6f2", "#86a9c4", "#3f5a70"],
  ["#efe7d2", "#c9a86a", "#6e5a30"],
  ["#dfe8d8", "#8fa886", "#44593f"],
  ["#f3d2c4", "#d9745a", "#6b2f22"],
  ["#dcdad0", "#8d8a7c", "#3a382f"],
]

function Photo({
  palette,
  className,
}: {
  palette: readonly [string, string, string]
  className?: string
}): React.ReactElement {
  const [sky, mid, dark] = palette
  return (
    <svg viewBox="0 0 60 60" preserveAspectRatio="xMidYMid slice" className={className}>
      <rect width="60" height="60" fill={sky} />
      <circle cx="42" cy="20" r="7" fill="#ffffff" fillOpacity="0.75" />
      <path d="M 0 44 L 14 28 L 26 40 L 38 24 L 60 46 L 60 60 L 0 60 Z" fill={mid} />
      <path d="M 0 52 L 18 40 L 32 50 L 46 38 L 60 50 L 60 60 L 0 60 Z" fill={dark} fillOpacity="0.85" />
    </svg>
  )
}

function GalleryScene(): React.ReactElement {
  return (
    <>
      <Window title="pixitor / gallery">
        <div className="flex h-full flex-col gap-2.5">
          <motion.div variants={rise} className="flex items-center gap-2">
            <ImagesIcon size={14} weight="bold" className="text-ink" />
            <Bar w={58} className="bg-ink/70" />
            <span className="ml-auto font-mono text-[9.5px] tracking-[0.08em] text-muted-ink uppercase">
              6 photos
            </span>
          </motion.div>
          <div className="grid flex-1 grid-cols-3 gap-2">
            {PHOTOS.map((palette, i) => (
              <motion.div
                key={i}
                variants={pop}
                custom={i + 1}
                className={cn(
                  "overflow-hidden rounded-md border",
                  i === 0 ? "border-primary" : "border-hairline"
                )}
              >
                <Photo palette={palette} className="size-full" />
              </motion.div>
            ))}
          </div>
        </div>
      </Window>

      {/* The selected photo, lifted out of the grid. */}
      <motion.div
        variants={pop}
        custom={14}
        className="absolute overflow-hidden rounded-lg border-4 border-surface-card shadow-[0_26px_40px_-18px_rgba(38,37,30,0.6)]"
        style={{ left: 196, top: 176, width: 150, height: 112, z: 90, rotate: 4 }}
      >
        <Photo palette={PHOTOS[0]} className="size-full" />
      </motion.div>
      <Floating left={56} top={330} depth={70} order={17}>
        <DownloadSimpleIcon size={13} weight="bold" className="text-primary" />
        Download
      </Floating>
    </>
  )
}

const SCENES: Record<SceneId, (props: SceneProps) => React.ReactElement> = {
  dataset: DatasetScene,
  quotes: QuotesScene,
  dashboard: DashboardScene,
  store: StoreScene,
  gallery: GalleryScene,
}
