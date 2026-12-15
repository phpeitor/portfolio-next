import gsap from "gsap"
import * as THREE from "three"

/*
 * 3D scene for the Approach section.
 *
 * Twenty-seven small blocks tell the four steps as one continuous object:
 *
 *   0  Understand   a loose, drifting cloud around one accent block: the goal
 *   1  Smallest     everything else is removed; a 2×2 tile is all that stays
 *   2  Build        the blocks return as three stacked layers: architecture
 *   3  Refine       the layers close into one seamless cube
 *
 * The camera is orthographic with one unit = one CSS pixel and the origin at
 * the centre of the stage, so the caller can park the object over any DOM
 * column by passing that column's x offset. GSAP tweens the per-block state;
 * the render loop only applies it (plus a slow turn and a pointer lean).
 *
 * The same px mapping lets DOM callouts follow the object: a "Goal" tag stays
 * pinned to the accent block through all four steps, and three tags name the
 * layers in step 2 (see attach()).
 *
 * This module pulls in three + gsap, so it is loaded with a dynamic import and
 * never ships in the page's initial JavaScript.
 */

export type ApproachLabels = {
  /** Pinned above the accent block. */
  goal: HTMLElement | null
  /** Beside the three layers of step 2, top to bottom. */
  layers: (HTMLElement | null)[]
}

export type ApproachScene = {
  /** DOM callouts the scene positions every frame (top-left origin, px). */
  attach: (labels: ApproachLabels) => void
  /** Move to a step (0–3), with the object centred `x` px from the stage centre. */
  setStep: (step: number, x: number, immediate?: boolean) => void
  resize: () => void
  start: () => void
  stop: () => void
  dispose: () => void
}

type BlockState = {
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  rx: number
  ry: number
  rz: number
  /** 0–1: how much the block floats (only the cloud of step 0 does). */
  drift: number
}

type Block = {
  mesh: THREE.Mesh
  state: BlockState
  /** Grid cell, each axis in −1 | 0 | 1. */
  cell: [number, number, number]
  /** Stable pseudo-random values in 0–1, used for the cloud and the drift. */
  seed: [number, number, number, number]
  accent: boolean
}

const STEPS = 4
// The accent block: top centre of the finished cube.
const ACCENT_CELL: [number, number, number] = [0, 1, 0]
// Besides the accent, the blocks that survive step 1 and where each one sits
// in the 2×2 tile (in half-spacings).
const TILE: { cell: [number, number, number]; at: [number, number] }[] = [
  { cell: [0, 1, 0], at: [-0.5, -0.5] },
  { cell: [1, 0, 0], at: [0.5, -0.5] },
  { cell: [0, 0, 1], at: [-0.5, 0.5] },
  { cell: [1, 0, 1], at: [0.5, 0.5] },
]

/** Small deterministic PRNG, so the cloud looks the same on every visit. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function cssColor(name: string, fallback: string): THREE.Color {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
  return new THREE.Color(/^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback)
}

export function createApproachScene(
  canvas: HTMLCanvasElement
): ApproachScene | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    })
  } catch {
    return null
  }
  renderer.setClearColor(0x000000, 0)

  const ink = cssColor("--ink", "#26251e")
  const paper = cssColor("--surface-card", "#ffffff")
  const accent = cssColor("--primary", "#f54e00")

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000)
  camera.position.set(0, 0, 400)

  // Soft, warm light: faces read as paper, never as flat grey.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xefe9dc, 2.3))
  const sun = new THREE.DirectionalLight(0xffffff, 1.15)
  sun.position.set(-0.6, 1, 0.8)
  scene.add(sun)

  // carrier: travels along x. rig: the tilted, slowly turning object.
  const carrier = new THREE.Group()
  const rig = new THREE.Group()
  carrier.add(rig)
  scene.add(carrier)

  const box = new THREE.BoxGeometry(1, 1, 1)
  const edgeGeometry = new THREE.EdgesGeometry(box)
  const paperMaterial = new THREE.MeshLambertMaterial({ color: paper })
  const accentMaterial = new THREE.MeshLambertMaterial({ color: accent })
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: ink,
    transparent: true,
    opacity: 0.5,
  })

  // Soft contact shadow under the object.
  // A radial falloff, so the shadow has no edge.
  const shadowCanvas = document.createElement("canvas")
  shadowCanvas.width = shadowCanvas.height = 128
  const shadowCtx = shadowCanvas.getContext("2d")
  if (shadowCtx) {
    const fade = shadowCtx.createRadialGradient(64, 64, 0, 64, 64, 64)
    fade.addColorStop(0, "rgba(255,255,255,1)")
    fade.addColorStop(0.45, "rgba(255,255,255,0.45)")
    fade.addColorStop(1, "rgba(255,255,255,0)")
    shadowCtx.fillStyle = fade
    shadowCtx.fillRect(0, 0, 128, 128)
  }
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas)
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: ink,
    // The gradient lives in the texture's alpha channel.
    map: shadowTexture,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  })
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 48), shadowMaterial)
  shadow.rotation.x = -Math.PI / 2
    const shadowTilt = new THREE.Group()
  shadowTilt.add(shadow)
  carrier.add(shadowTilt)

  const random = mulberry32(27)
  const blocks: Block[] = []
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      for (let k = -1; k <= 1; k++) {
        const isAccent =
          i === ACCENT_CELL[0] && j === ACCENT_CELL[1] && k === ACCENT_CELL[2]
        const mesh = new THREE.Mesh(
          box,
          isAccent ? accentMaterial : paperMaterial
        )
        mesh.add(new THREE.LineSegments(edgeGeometry, edgeMaterial))
        rig.add(mesh)
        blocks.push({
          mesh,
          cell: [i, j, k],
          seed: [random(), random(), random(), random()],
          accent: isAccent,
          state: {
            x: 0,
            y: 0,
            z: 0,
            sx: 0,
            sy: 0,
            sz: 0,
            rx: 0,
            ry: 0,
            rz: 0,
            drift: 0,
          },
        })
      }
    }
  }

  const accentBlock = blocks.find((block) => block.accent)
  let labels: ApproachLabels = { goal: null, layers: [] }
  const probe = new THREE.Vector3()

  // Sizes, in CSS px; set in resize().
  let unit = 24
  let width = 1
  let height = 1

  function target(block: Block, step: number): BlockState {
    const [i, j, k] = block.cell
    const [a, b, c, d] = block.seed
    const gap = unit * 1.18

    if (step === 0) {
      if (block.accent) {
        return {
          x: 0,
          y: 0,
          z: 0,
          sx: unit * 1.15,
          sy: unit * 1.15,
          sz: unit * 1.15,
          rx: 0,
          ry: 0,
          rz: 0,
          drift: 0.25,
        }
      }
      // Points on a loose shell around the goal.
      const theta = a * Math.PI * 2
      const phi = Math.acos(2 * b - 1)
      const radius = unit * (1.9 + c * 1.45)
      const size = unit * (0.34 + d * 0.3)
      return {
        x: radius * Math.sin(phi) * Math.cos(theta),
        y: radius * Math.cos(phi) * 0.78,
        z: radius * Math.sin(phi) * Math.sin(theta),
        sx: size,
        sy: size,
        sz: size,
        rx: a * Math.PI,
        ry: b * Math.PI,
        rz: c * Math.PI,
        drift: 1,
      }
    }

    if (step === 1) {
      const kept = TILE.find(
        (t) => t.cell[0] === i && t.cell[1] === j && t.cell[2] === k
      )
      if (!kept) {
        // Removed: collapses toward the tile and vanishes.
        return {
          x: i * gap * 0.35,
          y: j * gap * 0.35,
          z: k * gap * 0.35,
          sx: 0,
          sy: 0,
          sz: 0,
          rx: a * Math.PI,
          ry: b * Math.PI,
          rz: 0,
          drift: 0,
        }
      }
      return {
        x: kept.at[0] * gap,
        y: 0,
        z: kept.at[1] * gap,
        sx: unit,
        sy: unit,
        sz: unit,
        rx: 0,
        ry: 0,
        rz: 0,
        drift: 0,
      }
    }

    if (step === 2) {
      // Three slabs with air between them.
      return {
        x: i * gap,
        y: j * unit * 1.55,
        z: k * gap,
        sx: unit,
        sy: unit * 0.5,
        sz: unit,
        rx: 0,
        ry: 0,
        rz: 0,
        drift: 0,
      }
    }

    // One seamless cube.
    return {
      x: i * unit,
      y: j * unit,
      z: k * unit,
      sx: unit,
      sy: unit,
      sz: unit,
      rx: 0,
      ry: 0,
      rz: 0,
      drift: 0,
    }
  }

  // Scene-wide values GSAP animates alongside the blocks.
  const stage = { x: 0, edge: 0.5, shadow: 0, lift: 0, layers: 0 }
  const EDGE_OPACITY = [0.42, 0.55, 0.5, 0.14]
  const SHADOW_RADIUS = [2.9, 1.7, 2.4, 2.4]

  let current = 0
  function setStep(step: number, x: number, immediate = false): void {
    current = Math.min(STEPS - 1, Math.max(0, step))
    const moving = Math.abs(x - stage.x) > 1
    blocks.forEach((block, index) => {
      const to = target(block, current)
      gsap.killTweensOf(block.state)
      if (immediate) Object.assign(block.state, to)
      else {
        gsap.to(block.state, {
          ...to,
          duration: 1.25,
          ease: "expo.inOut",
          // Ripple outward from the centre of the object.
          delay:
            Math.hypot(block.cell[0], block.cell[1], block.cell[2]) * 0.05 +
            (index % 3) * 0.012,
        })
      }
    })
    gsap.killTweensOf(stage)
    const sceneTo = {
      x,
      edge: EDGE_OPACITY[current],
      shadow: SHADOW_RADIUS[current] * unit,
      layers: current === 2 ? 1 : 0,
    }
    if (immediate) Object.assign(stage, sceneTo, { lift: 0 })
    else {
      gsap.to(stage, { ...sceneTo, duration: 1.3, ease: "expo.inOut" })
      // A small hop while it travels to the next column.
      if (moving) {
        gsap.fromTo(
          stage,
          { lift: 0 },
          {
            lift: 1,
            duration: 0.6,
            ease: "sine.out",
            yoyo: true,
            repeat: 1,
            overwrite: false,
          }
        )
      } else stage.lift = 0
    }
  }

  function resize(): void {
    width = canvas.clientWidth || 1
    height = canvas.clientHeight || 1
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    camera.left = -width / 2
    camera.right = width / 2
    camera.top = height / 2
    camera.bottom = -height / 2
    camera.updateProjectionMatrix()
    const next = Math.max(16, Math.min(29, height / 8.8))
    if (next !== unit) {
      unit = next
      setStep(current, stage.x, true)
    }
  }

  // Pointer lean, eased in the loop.
  const lean = { x: 0, y: 0, tx: 0, ty: 0 }
  const onPointerMove = (event: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    lean.tx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1))
    lean.ty = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1))
  }
  window.addEventListener("pointermove", onPointerMove, { passive: true })

  const TILT = 0.52
  let frame = 0
  let last = 0
  let time = 0
  let turn = Math.PI / 4

  const render = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    time += dt
    turn += dt * 0.16

    lean.x += (lean.tx - lean.x) * Math.min(1, dt * 3)
    lean.y += (lean.ty - lean.y) * Math.min(1, dt * 3)

    carrier.position.x = stage.x
    carrier.position.y = unit * 0.3 + stage.lift * unit * 0.55
    rig.rotation.set(TILT + lean.y * 0.14, turn + lean.x * 0.28, 0)

    shadowTilt.rotation.x = TILT
    shadowTilt.position.y = -unit * 2.75 - stage.lift * unit * 0.55
    // The disc lies in its local XY plane (it is rotated flat above).
    shadow.scale.set(stage.shadow, stage.shadow, 1)
    shadowMaterial.opacity = 0.16 * (1 - stage.lift * 0.35)
    edgeMaterial.opacity = stage.edge

    for (const block of blocks) {
      const s = block.state
      const [a, b, c] = block.seed
      const float = s.drift * unit * 0.3
      block.mesh.position.set(
        s.x + Math.sin(time * 0.5 + a * 6.28) * float,
        s.y + Math.sin(time * 0.62 + b * 6.28) * float,
        s.z + Math.cos(time * 0.45 + c * 6.28) * float
      )
      block.mesh.rotation.set(
        s.rx + s.drift * time * 0.12,
        s.ry + s.drift * time * 0.1,
        s.rz
      )
      block.mesh.scale.set(
        Math.max(s.sx, 0.0001),
        Math.max(s.sy, 0.0001),
        Math.max(s.sz, 0.0001)
      )
      block.mesh.visible = s.sx > 0.05
    }

    renderer.render(scene, camera)

    // Callouts, in stage px from the top-left corner.
    if (labels.goal && accentBlock) {
      accentBlock.mesh.getWorldPosition(probe)
      const top = height / 2 - probe.y - accentBlock.state.sy * 0.78
      labels.goal.style.transform = `translate3d(${width / 2 + probe.x}px, ${top}px, 0)`
    }
    const layerStep = unit * 1.55 * Math.cos(rig.rotation.x)
    labels.layers.forEach((el, index) => {
      if (!el) return
      const x = width / 2 + carrier.position.x + unit * 2.55
      const y = height / 2 - carrier.position.y - (1 - index) * layerStep
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
      el.style.opacity = String(stage.layers)
    })

    frame = requestAnimationFrame(render)
  }

  resize()
  setStep(0, 0, true)

  return {
    attach(next) {
      labels = next
    },
    setStep,
    resize,
    start() {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(render)
    },
    stop() {
      cancelAnimationFrame(frame)
      frame = 0
    },
    dispose() {
      cancelAnimationFrame(frame)
      frame = 0
      window.removeEventListener("pointermove", onPointerMove)
      blocks.forEach((block) => gsap.killTweensOf(block.state))
      gsap.killTweensOf(stage)
      box.dispose()
      edgeGeometry.dispose()
      shadow.geometry.dispose()
      paperMaterial.dispose()
      accentMaterial.dispose()
      edgeMaterial.dispose()
      shadowMaterial.dispose()
      shadowTexture.dispose()
      renderer.dispose()
    },
  }
}
