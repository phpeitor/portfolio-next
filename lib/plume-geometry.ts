// Shared geometry for the animated plume over contact-cover-image.png.
// Both animated layers are <canvas> elements with the photo's aspect ratio and
// the same object-fit: cover / object-position as the photo, so a screen point
// maps to photo pixels with the same math the browser uses to draw them.

export const IMG_W = 2672
export const IMG_H = 1504

/** Hot core of the plume, in photo px. */
export const PLUME_CORE = { x: 960, y: 380 }

function parsePosition(value: string): [number, number] {
  const keyword: Record<string, number> = {
    left: 0,
    top: 0,
    center: 0.5,
    right: 1,
    bottom: 1,
  }
  const parts = value.trim().split(/\s+/)
  const read = (part: string | undefined) => {
    if (!part) return 0.5
    if (part in keyword) return keyword[part]
    if (part.endsWith("%")) return parseFloat(part) / 100
    return 0.5
  }
  return [read(parts[0]), read(parts[1])]
}

export type CoverMap = {
  /** Screen px → photo px. */
  toImage: (clientX: number, clientY: number) => { x: number; y: number }
  /** Photo px → screen px. */
  toScreen: (x: number, y: number) => { x: number; y: number }
  /** Screen px per photo px. */
  scale: number
}

export function coverMap(canvas: HTMLCanvasElement): CoverMap {
  const rect = canvas.getBoundingClientRect()
  const scale = Math.max(rect.width / IMG_W, rect.height / IMG_H)
  const [px, py] = parsePosition(getComputedStyle(canvas).objectPosition)
  const ox = rect.left + (rect.width - IMG_W * scale) * px
  const oy = rect.top + (rect.height - IMG_H * scale) * py
  return {
    scale,
    toImage: (cx, cy) => ({ x: (cx - ox) / scale, y: (cy - oy) / scale }),
    toScreen: (x, y) => ({ x: ox + x * scale, y: oy + y * scale }),
  }
}

/**
 * 0 → 1 as the plume core scrolls from the bottom of the viewport up to ~40%
 * of its height: the plume "ignites" as the visitor reaches it.
 */
export function igniteProgress(canvas: HTMLCanvasElement): number {
  const vh = window.innerHeight || 1
  const core = coverMap(canvas).toScreen(PLUME_CORE.x, PLUME_CORE.y)
  const t = (vh - core.y) / (vh * 0.6)
  return Math.min(1, Math.max(0, t))
}

/** Pointer position in photo px, shared by both layers (null = no pointer). */
export function trackPointer(
  canvas: HTMLCanvasElement,
  onMove: (point: { x: number; y: number } | null) => void
): () => void {
  const move = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      onMove(null)
      return
    }
    onMove(coverMap(canvas).toImage(event.clientX, event.clientY))
  }
  const leave = () => onMove(null)
  // A finger has no hover: release the stir when it lifts.
  const up = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") onMove(null)
  }
  window.addEventListener("pointermove", move, { passive: true })
  window.addEventListener("pointerdown", move, { passive: true })
  window.addEventListener("pointerup", up, { passive: true })
  window.addEventListener("pointercancel", up, { passive: true })
  document.documentElement.addEventListener("pointerleave", leave)
  return () => {
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerdown", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", up)
    document.documentElement.removeEventListener("pointerleave", leave)
  }
}
