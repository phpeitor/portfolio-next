"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  IMG_H,
  IMG_W,
  igniteProgress,
  trackPointer,
} from "@/lib/plume-geometry"
import { STACK_ICONS } from "@/lib/stack-icons"
import { useReducedMotion } from "@/lib/use-reduced-motion"

// Animated layer for the smoke/ink plume rising from the cap in
// contact-cover-image.png: a few slow motes and the odd glint, kept sparse so
// it stays an accent. The canvas bitmap keeps the photo's aspect ratio and
// gets the same object-fit/object-position classes as the <Image>, so the
// browser maps it exactly like the photo: we draw in photo pixel coordinates.
//
// Now and then a larger bubble rises with the mark of one of the technologies
// from the Stack section inside it, drawn in the same ink tone as the plume.

// Top of the cap, where the plume starts (photo px).
const SOURCE = { x: 790, y: 640, rx: 170, ry: 36 }
// Rough outline of the plume, for the twinkles.
const PLUME: [number, number][] = [
  [600, 650],
  [880, 640],
  [960, 880],
  [1200, 720],
  [1700, 260],
  [1560, 0],
  [780, 0],
  [360, 150],
  [470, 470],
]
// Core of the plume, gently glowing.
const CORE = { x: 960, y: 380, r: 300 }

const COLORS = ["201,116,31", "160,82,26", "227,165,74", "236,190,112"]

type Ember = {
  x: number
  y: number
  vx: number
  vy: number
  /** Natural drift; the pointer's push relaxes back to it. */
  bx: number
  r: number
  life: number
  age: number
  phase: number
  color: string
}

// A larger bubble carrying a stack icon.
type Bubble = {
  x: number
  y: number
  vx: number
  vy: number
  /** Natural drift; the pointer's push relaxes back to it. */
  bx: number
  /** Radius in photo px. */
  r: number
  life: number
  age: number
  phase: number
  icon: Path2D
}

// Seconds between bubbles, and how many may be on screen at once.
const BUBBLE_EVERY = 2.4
const BUBBLE_MAX = 5
// Bubble radius on screen, in CSS px (converted to photo px per breakpoint).
const BUBBLE_RADIUS = { min: 15, max: 23 }
const INK = "96,54,22"

type Twinkle = { x: number; y: number; age: number; life: number; r: number }

function inPolygon(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function spawnEmber(): Ember {
  const a = Math.random() * Math.PI * 2
  const d = Math.sqrt(Math.random())
  // Mostly up-and-to-the-right, like the plume; some drift up-left.
  const angle = ((rand(-105, -38) * Math.PI) / 180) as number
  const speed = rand(26, 58)
  return {
    x: SOURCE.x + Math.cos(a) * SOURCE.rx * d,
    y: SOURCE.y + Math.sin(a) * SOURCE.ry * d,
    vx: Math.cos(angle) * speed,
    bx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    r: rand(1.6, 3.8),
    life: rand(5, 9),
    age: 0,
    phase: rand(0, Math.PI * 2),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  }
}

function spawnBubble(icon: Path2D, r: number): Bubble {
  // Up-and-to-the-right along the plume, slower than the motes.
  const angle = (rand(-98, -52) * Math.PI) / 180
  const speed = rand(24, 40)
  return {
    x: SOURCE.x + rand(-0.6, 0.9) * SOURCE.rx,
    y: SOURCE.y - r - rand(10, 60),
    vx: Math.cos(angle) * speed,
    bx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    r,
    life: rand(11, 15),
    age: 0,
    phase: rand(0, Math.PI * 2),
    icon,
  }
}

function spawnTwinkle(): Twinkle | null {
  for (let tries = 0; tries < 12; tries++) {
    const x = rand(360, 1700)
    const y = rand(0, 880)
    if (inPolygon(x, y, PLUME)) {
      return { x, y, age: 0, life: rand(1.8, 3.2), r: rand(5, 10) }
    }
  }
  return null
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fill()
}

type Props = {
  className?: string
  /** Seconds between stack bubbles, and how many may be up at once. */
  bubbleEvery?: number
  bubbleMax?: number
}

export function PlumeEmbers({
  className,
  bubbleEvery = BUBBLE_EVERY,
  bubbleMax = BUBBLE_MAX,
}: Props) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const prefersReducedMotion = useReducedMotion()

  React.useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx || prefersReducedMotion) return

    let scale = 0.5
    // CSS px per photo px, to size the bubbles in screen terms.
    let cssScale = 0.5
    const resize = () => {
      // Bitmap resolution ≈ how big the photo is drawn on screen (cover).
      const cover = Math.max(
        canvas.clientWidth / IMG_W,
        canvas.clientHeight / IMG_H
      )
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cssScale = cover || 0.5
      scale = Math.min(1, Math.max(0.3, cover * dpr))
      canvas.width = Math.round(IMG_W * scale)
      canvas.height = Math.round(IMG_H * scale)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const embers: Ember[] = []
    const twinkles: Twinkle[] = []
    const bubbles: Bubble[] = []
    const icons = STACK_ICONS.map((icon) => new Path2D(icon.path))
    // Shuffled deck, so every icon shows once before any repeats.
    let deck: Path2D[] = []
    const nextIcon = (): Path2D => {
      if (!deck.length) {
        // Skip the marks still on screen, so none shows up twice at once.
        const up = new Set(bubbles.map((bubble) => bubble.icon))
        deck = icons.filter((icon) => !up.has(icon))
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[deck[i], deck[j]] = [deck[j], deck[i]]
        }
      }
      return deck.pop() as Path2D
    }
    // First bubble shortly after the plume comes into view.
    let bubbleAcc = 0.6
    let spawnAcc = 0
    let twinkleAcc = 0
    let last = performance.now()
    let time = 0
    let frame = 0
    let visible = false
    let ignite = 0
    let pointer: { x: number; y: number } | null = null
    const untrack = trackPointer(canvas, (point) => {
      pointer = point
    })

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      time += dt
      ignite += (igniteProgress(canvas) - ignite) * Math.min(1, dt * 0.7)

      // A sparse, steady trickle; slightly denser once the plume is in view.
      spawnAcc += dt * (1.5 + 3.5 * ignite)
      while (spawnAcc >= 1 && embers.length < 36) {
        embers.push(spawnEmber())
        spawnAcc -= 1
      }
      // Bubbles only once the plume is in view, at a steady, unhurried pace.
      if (ignite > 0.35) bubbleAcc += dt / bubbleEvery
      if (bubbleAcc >= 1) {
        bubbleAcc = 0
        if (bubbles.length < bubbleMax) {
          const r = rand(BUBBLE_RADIUS.min, BUBBLE_RADIUS.max) / cssScale
          bubbles.push(spawnBubble(nextIcon(), r))
        }
      }
      twinkleAcc += dt * 0.7
      while (twinkleAcc >= 1) {
        const tw = twinkles.length < 4 ? spawnTwinkle() : null
        if (tw) twinkles.push(tw)
        twinkleAcc -= 1
      }

      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, IMG_W, IMG_H)

      // Breathing glow at the plume core.
      const breath = 0.5 + 0.5 * Math.sin(time * 0.6)
      const glow = ctx.createRadialGradient(
        CORE.x,
        CORE.y,
        0,
        CORE.x,
        CORE.y,
        CORE.r * (0.9 + breath * 0.15)
      )
      glow.addColorStop(
        0,
        `rgba(222,140,50,${(0.05 + breath * 0.05) * (0.4 + 0.6 * ignite)})`
      )
      glow.addColorStop(1, "rgba(222,140,50,0)")
      ctx.fillStyle = glow
      ctx.fillRect(
        CORE.x - CORE.r * 1.1,
        CORE.y - CORE.r * 1.1,
        CORE.r * 2.2,
        CORE.r * 2.2
      )

      // Embers rising along the plume.
      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i]
        e.age += dt
        if (e.age >= e.life) {
          embers.splice(i, 1)
          continue
        }
        const wobble = Math.sin(time * 1.1 + e.phase) * 10
        // The pointer blows sparks away.
        if (pointer) {
          const dx = e.x - pointer.x
          const dy = e.y - pointer.y
          const d2 = dx * dx + dy * dy
          if (d2 < 260 * 260) {
            const d = Math.sqrt(d2) + 1
            const push = (1 - d / 260) * 380 * dt
            e.vx += (dx / d) * push
            e.vy += (dy / d) * push
          }
        }
        e.vx += (e.bx - e.vx) * Math.min(1, 0.8 * dt)
        e.x += (e.vx + wobble) * dt
        e.y += e.vy * dt
        e.vy *= 1 - 0.08 * dt
        const t = e.age / e.life
        const alpha = Math.min(1, t * 3) * (1 - t) * 0.6
        const r = e.r * (1 - t * 0.5)
        ctx.fillStyle = `rgba(${e.color},${alpha * 0.22})`
        ctx.beginPath()
        ctx.arc(e.x, e.y, r * 3, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = `rgba(${e.color},${alpha})`
        ctx.beginPath()
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2)
        ctx.fill()
      }

      // Stack bubbles: a thin ring, a veil of paper, and the mark in ink.
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i]
        b.age += dt
        if (b.age >= b.life) {
          bubbles.splice(i, 1)
          continue
        }
        if (pointer) {
          const dx = b.x - pointer.x
          const dy = b.y - pointer.y
          const d2 = dx * dx + dy * dy
          if (d2 < 300 * 300) {
            const d = Math.sqrt(d2) + 1
            const push = (1 - d / 300) * 220 * dt
            b.vx += (dx / d) * push
            b.vy += (dy / d) * push
          }
        }
        // Bubbles nudge each other apart, so the marks stay readable.
        for (const other of bubbles) {
          if (other === b) continue
          const dx = b.x - other.x
          const dy = b.y - other.y
          const d = Math.sqrt(dx * dx + dy * dy) + 0.01
          const gap = (b.r + other.r) * 1.25
          if (d < gap) {
            const push = (1 - d / gap) * 90 * dt
            b.x += (dx / d) * push
            b.y += (dy / d) * push
          }
        }
        b.vx += (b.bx - b.vx) * Math.min(1, 0.8 * dt)
        b.x += (b.vx + Math.sin(time * 0.7 + b.phase) * 8) * dt
        b.y += b.vy * dt
        const t = b.age / b.life
        // Ease in over the first 12%, out over the last 30%.
        const fadeIn = Math.min(1, t / 0.12)
        const fadeOut = Math.min(1, (1 - t) / 0.3)
        const alpha = fadeIn * fadeIn * (3 - 2 * fadeIn) * fadeOut
        const r = b.r * (0.82 + 0.18 * fadeIn)

        ctx.fillStyle = `rgba(250,243,233,${alpha * 0.7})`
        ctx.beginPath()
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.lineWidth = 1.2 / cssScale
        ctx.strokeStyle = `rgba(201,116,31,${alpha * 0.7})`
        ctx.stroke()
        // Soft highlight on the upper-left rim.
        ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.7})`
        ctx.beginPath()
        ctx.arc(b.x, b.y, r * 0.8, Math.PI * 1.08, Math.PI * 1.42)
        ctx.stroke()

        // The mark, 24×24 path data scaled to ~half the bubble.
        const k = (r * 1.02) / 24
        ctx.save()
        ctx.translate(b.x - 12 * k, b.y - 12 * k)
        ctx.scale(k, k)
        ctx.fillStyle = `rgba(${INK},${alpha * 0.95})`
        ctx.fill(b.icon)
        ctx.restore()
      }

      // Twinkling sparks inside the plume.
      for (let i = twinkles.length - 1; i >= 0; i--) {
        const tw = twinkles[i]
        tw.age += dt
        if (tw.age >= tw.life) {
          twinkles.splice(i, 1)
          continue
        }
        const s = Math.sin((tw.age / tw.life) * Math.PI)
        ctx.fillStyle = `rgba(214,140,48,${s * 0.5})`
        drawStar(ctx, tw.x, tw.y, tw.r * s)
      }

      frame = requestAnimationFrame(step)
    }

    const start = () => {
      if (frame || !visible || document.hidden) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) start()
      else stop()
    })
    io.observe(canvas)
    const onVisibility = () => (document.hidden ? stop() : start())
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      stop()
      untrack()
      io.disconnect()
      ro.disconnect()
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [bubbleEvery, bubbleMax, prefersReducedMotion])

  if (prefersReducedMotion) return null

  return (
    <canvas
      ref={canvasRef}
      width={IMG_W / 2}
      height={IMG_H / 2}
      aria-hidden
      className={cn("pointer-events-none", className)}
    />
  )
}
