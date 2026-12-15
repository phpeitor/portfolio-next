"use client"

import * as React from "react"
import Image from "next/image"
import {
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react"
import { LockSimpleIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"

/*
 * Project scenes.
 *
 * Each project card shows a short screen recording of the real, live site —
 * with that site's own animations — inside a browser window tilted in 3D.
 * The window pops in when its card becomes the active slide, leans toward the
 * pointer, and drifts slowly while on screen; the clip plays only while the
 * card is active. Everything is laid out on a fixed 400px stage and scaled to
 * the card, so proportions hold at any size. Reduced motion → the poster
 * frame, flat and still.
 *
 * Clips live in public/assets/projects/<clip>.mp4 with a matching .jpg poster
 * (800×500, recorded from the site named in `host`).
 */

const STAGE = 400

// Browser window on the stage: title bar + a 16:10 viewport.
const WINDOW = { left: 26, top: 74, width: 348, bar: 30, view: 217.5 }

const pop: Variants = {
  hidden: { opacity: 0, scale: 0.86 },
  show: (i: number = 0) => ({
    opacity: 1,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 24,
      delay: 0.1 + i * 0.12,
    },
  }),
}

type ProjectSceneProps = {
  /** File name (no extension) of the clip + poster in /assets/projects. */
  clip: string
  /** Host shown in the window's address bar. */
  host: string
  /** Animation tech used by the site itself, shown on a floating chip. */
  tech?: string
  /** True while this project's card is the active slide. */
  play: boolean
  reduceMotion: boolean | null
  /** Text alternative describing the recording. */
  label: string
  className?: string
}

export function ProjectScene({
  clip,
  host,
  tech,
  play,
  reduceMotion,
  label,
  className,
}: ProjectSceneProps): React.ReactElement {
  const still = reduceMotion ?? false
  const frameRef = React.useRef<HTMLDivElement>(null)
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const [scale, setScale] = React.useState(1)
  const [playing, setPlaying] = React.useState(false)
  const inView = useInView(frameRef, { margin: "-60px" })
  const live = play && inView && !still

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

  // Play the clip from the start while this card is the one on stage; the
  // file is only fetched the first time that happens (preload="none").
  React.useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (!live) {
      video.pause()
      return
    }
    video.currentTime = 0
    void video.play().catch(() => {})
  }, [live])

  // Pointer position over the card, -1..1 on each axis; the window leans
  // toward it. Resting pose is a fixed three-quarter tilt.
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const spring = { stiffness: 120, damping: 18, mass: 0.6 }
  const rotateY = useSpring(useTransform(px, [-1, 1], [-22, -4]), spring)
  const rotateX = useSpring(useTransform(py, [-1, 1], [15, 2]), spring)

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

  const poster = `/assets/projects/${clip}.jpg`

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
            animate={live ? { y: [0, -7, 0] } : { y: 0 }}
            transition={
              live
                ? { duration: 6, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.4 }
            }
          >
            {/* Browser window */}
            <motion.div
              variants={pop}
              className="absolute overflow-hidden rounded-xl border border-hairline-strong bg-surface-card shadow-[0_34px_60px_-28px_rgba(38,37,30,0.55)]"
              style={{
                left: WINDOW.left,
                top: WINDOW.top,
                width: WINDOW.width,
                height: WINDOW.bar + WINDOW.view,
              }}
            >
              <div
                className="flex items-center gap-1.5 border-b border-hairline bg-canvas-soft px-3"
                style={{ height: WINDOW.bar }}
              >
                <span className="size-2 rounded-full bg-hairline-strong" />
                <span className="size-2 rounded-full bg-hairline-strong" />
                <span className="size-2 rounded-full bg-hairline-strong" />
                <span className="mx-auto flex h-[18px] items-center gap-1 rounded-full border border-hairline bg-surface-card px-2.5 font-mono text-[9.5px] tracking-[0.03em] text-muted-ink">
                  <LockSimpleIcon size={9} weight="fill" />
                  {host}
                </span>
                <span className="w-9" />
              </div>
              <div className="relative bg-ink" style={{ height: WINDOW.view }}>
                <Image
                  src={poster}
                  alt=""
                  fill
                  sizes="(min-width: 768px) 480px, 90vw"
                  className="object-cover"
                />
                {!still && (
                  <video
                    ref={videoRef}
                    muted
                    loop
                    playsInline
                    preload="none"
                    src={`/assets/projects/${clip}.mp4`}
                    onPlaying={() => setPlaying(true)}
                    className={cn(
                      "absolute inset-0 size-full object-cover transition-opacity duration-300",
                      playing ? "opacity-100" : "opacity-0"
                    )}
                  />
                )}
              </div>
            </motion.div>

            {/* Chips floating in front of the window */}
            <Floating left={44} top={WINDOW.top + WINDOW.bar + WINDOW.view - 14} depth={70} order={2}>
              <span className="relative flex size-1.5">
                {live ? (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-70" />
                ) : null}
                <span className="relative inline-flex size-1.5 rounded-full bg-success" />
              </span>
              Live
            </Floating>
            {tech ? (
              <Floating right={40} top={WINDOW.top - 16} depth={50} order={3}>
                <span className="size-1.5 rounded-full bg-primary" />
                {tech}
              </Floating>
            ) : null}
          </motion.div>
        </motion.div>
      </div>
    </div>
  )
}

/** A chip that floats in front of the window (depth = translateZ in px). */
function Floating({
  left,
  right,
  top,
  depth,
  order,
  children,
}: {
  left?: number
  right?: number
  top: number
  depth: number
  order: number
  children: React.ReactNode
}): React.ReactElement {
  return (
    <motion.div
      variants={pop}
      custom={order}
      className="absolute flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-card px-2.5 py-1.5 font-mono text-[10px] tracking-[0.04em] text-ink shadow-[0_18px_30px_-16px_rgba(38,37,30,0.55)]"
      style={{ left, right, top, z: depth }}
    >
      {children}
    </motion.div>
  )
}
