import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"

/*
 * 3D number for the 404 and 403 pages, built from the same blocks as the
 * Approach section, with the same single accent block.
 *
 *   404  loose: the blocks drift, scatter under the pointer and burst on a
 *        press, then find their way back. One corner of the 0 is missing: the
 *        accent block floats next to its gap.
 *   403  locked: a dark, stiff wall that only gives a little when pressed and
 *        shakes its head on a click. The accent glows inside the 0.
 *
 * setActive(true) (the main action is hovered or focused) tells what that
 * action does: the missing piece goes home, or the 0 opens and lets it out.
 *
 * One world unit is one block. Every block is a spring pulled to its home
 * cell, so all motion is interruptible. Loaded with a dynamic import.
 */

export type StatusCode = "404" | "403"

export type StatusScene = {
  setActive: (active: boolean) => void
  /** Re-read the canvas size and the slot the number has to fill. */
  resize: () => void
  start: () => void
  stop: () => void
  dispose: () => void
}

const GLYPHS: Record<string, string[]> = {
  "0": ["#####", "#...#", "#...#", "#...#", "#...#", "#...#", "#####"],
  "3": ["#####", "....#", "....#", "#####", "....#", "....#", "#####"],
  "4": ["#...#", "#...#", "#...#", "#####", "....#", "....#", "....#"],
}
const COLS = 17
const ROWS = 7
/** Room around the number, in blocks, inside the slot it fills. */
const FIT = { w: COLS + 1.6, h: ROWS + 3.4 }
const FOV = 26

type Block = {
  home: THREE.Vector3
  pos: THREE.Vector3
  vel: THREE.Vector3
  seed: [number, number, number]
  /** Seconds before it enters. */
  delay: number
  /** Belongs to the 0. */
  ring: boolean
}

type Options = {
  canvas: HTMLCanvasElement
  /** The element whose box the number is centred in and sized to. */
  slot: HTMLElement
  code: StatusCode
  /** Reduced motion: assembled from the start, redrawn only on changes. */
  still: boolean
}

export function createStatusScene({
  canvas,
  slot,
  code,
  still,
}: Options): StatusScene | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    return null
  }
  const loose = code === "404"
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  // Soft on paper, where the edge shows; the cheaper kind is enough on dark.
  renderer.shadowMap.type = loose ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400)
  const rig = new THREE.Group()
  scene.add(rig)

  // --- Light -------------------------------------------------------------------
  scene.add(
    loose
      ? new THREE.HemisphereLight(0xffffff, 0xcdb79a, 2.2)
      : new THREE.HemisphereLight(0xfff4e6, 0x14130f, 0.75)
  )
  const sun = new THREE.DirectionalLight(0xffffff, loose ? 2.4 : 1.1)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(loose ? 1024 : 2048)
  sun.shadow.radius = 5
  sun.shadow.blurSamples = 8
  if (loose) sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.04
  Object.assign(sun.shadow.camera, {
    left: -16,
    right: 16,
    top: 12,
    bottom: -12,
    near: 1,
    far: 60,
  })
  scene.add(sun, sun.target)
  // Only the locked version glows.
  const glow = new THREE.PointLight(0xff6a1f, 0, 16, 1.6)
  rig.add(glow)

  // --- Objects -------------------------------------------------------------------
  const geometry = new RoundedBoxGeometry(0.94, 0.94, 0.94, 3, 0.1)
  const material = new THREE.MeshStandardMaterial({
    color: loose ? 0x35332a : 0x3b392f,
    roughness: loose ? 0.6 : 0.5,
  })
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: 0xf54e00,
    roughness: 0.5,
    emissive: 0xf54e00,
    emissiveIntensity: loose ? 0.12 : 0.9,
  })
  // The wall behind: paper that only shows the shadow, or a dark surface that
  // picks up the glow.
  const wallGeometry = new THREE.PlaneGeometry(160, 100)
  const wallMaterial = loose
    ? new THREE.ShadowMaterial({ color: 0x5b3a1c, opacity: 0.2 })
    : new THREE.MeshStandardMaterial({ color: 0x26251e, roughness: 0.95 })
  const wall = new THREE.Mesh(wallGeometry, wallMaterial)
  wall.position.z = -2.2
  wall.receiveShadow = true
  scene.add(wall)

  const at = (col: number, row: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(col - (COLS - 1) / 2, (ROWS - 1) / 2 - row, z)
  // The gap: top-right corner of the 0.
  const GAP = { col: 10, row: 0 }

  const blocks: Block[] = []
  code.split("").forEach((digit, index) => {
    GLYPHS[digit].forEach((line, row) => {
      line.split("").forEach((cell, x) => {
        const col = index * 6 + x
        if (cell !== "#") return
        if (loose && col === GAP.col && row === GAP.row) return
        for (const z of [-0.5, 0.5]) {
          const home = at(col, row, z)
          const seed: Block["seed"] = [
            Math.random() * 2 - 1,
            Math.random() * 2 - 1,
            Math.random() * 2 - 1,
          ]
          const from = loose
            ? new THREE.Vector3(
                home.x * 1.6 + seed[0] * 9,
                home.y * 1.6 + seed[1] * 9,
                6 + seed[2] * 10
              )
            : new THREE.Vector3(home.x, home.y + 13, home.z)
          blocks.push({
            home,
            pos: still ? home.clone() : from,
            vel: new THREE.Vector3(),
            seed,
            delay: loose
              ? Math.random() * 0.25
              : index * 0.16 + (ROWS - row) * 0.045,
            ring: index === 1,
          })
        }
      })
    })
  })
  const mesh = new THREE.InstancedMesh(geometry, material, blocks.length)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  rig.add(mesh)

  const accent = new THREE.Mesh(geometry, accentMaterial)
  accent.castShadow = loose
  rig.add(accent)
  const accentHome = loose ? at(GAP.col, GAP.row, 0.5) : new THREE.Vector3()
  const accentAway = loose
    ? accentHome.clone().add(new THREE.Vector3(1.05, 1.15, 1.1))
    : accentHome
  const accentPos = still
    ? accentAway.clone()
    : accentHome.clone().add(new THREE.Vector3(3, 10, 6))
  const accentVel = new THREE.Vector3()

  // --- State ---------------------------------------------------------------------
  const SPRING = loose ? 34 : 170
  const DAMPING = loose ? 6.5 : 17
  const REACH = loose ? 3 : 2.2

  let active = false
  let open = 0
  let time = 0
  let shake = 9
  let frame = 0
  let last = 0
  // On a device that can't keep up, sharpness goes before smoothness.
  let maxRatio = 2
  let slowFrames = 0
  const pointer = { x: 0, y: 0, on: false }
  const lean = { x: 0, y: 0, tx: 0, ty: 0 }
  let view = { w: 1, h: 1, unit: 1 }

  const goal = new THREE.Vector3()
  const force = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const ONE = new THREE.Vector3(1, 1, 1)

  /** Push from the pointer on something at `pos`, added to `force`. */
  const repel = (pos: THREE.Vector3, seedZ: number): void => {
    if (!pointer.on) return
    const dx = pos.x - pointer.x
    const dy = pos.y - pointer.y
    const d = Math.hypot(dx, dy)
    if (d > REACH) return
    const near = (1 - d / REACH) ** 2
    if (loose) {
      const push = (near * 250) / (d + 0.35)
      force.x += dx * push
      force.y += dy * push
      force.z += near * 70 * (0.6 + seedZ)
    } else {
      // The wall gives a little, straight back.
      force.z -= near * 110
    }
  }

  const draw = (): void => {
    const shakeX =
      shake < 1.2 ? Math.sin(shake * 38) * 0.42 * Math.exp(-shake * 5) : 0
    rig.position.x = wall.userData.x + shakeX
    rig.rotation.set(lean.y * 0.1, lean.x * 0.2, 0)

    blocks.forEach((block, i) => {
      // Tilt follows the distance from home, so a block lands square.
      const dx = block.pos.x - block.home.x
      const dy = block.pos.y - block.home.y
      const dz = block.pos.z - block.home.z
      if (loose) {
        euler.set(
          (dy + dz) * 0.5 * block.seed[0],
          (dx + dz) * 0.5 * block.seed[1],
          (dx + dy) * 0.5 * block.seed[2]
        )
      } else euler.set(0, 0, 0)
      turn.setFromEuler(euler)
      mesh.setMatrixAt(i, matrix.compose(block.pos, turn, ONE))
    })
    mesh.instanceMatrix.needsUpdate = true

    accent.position.copy(accentPos)
    if (loose) {
      const away = 1 - open
      accent.rotation.set(
        (0.5 + Math.sin(time * 0.6) * 0.35) * away,
        (0.7 + Math.sin(time * 0.43) * 0.5) * away,
        (0.25 + Math.sin(time * 0.5) * 0.2) * away
      )
    } else {
      const breath = 0.5 + 0.5 * Math.sin(time * 1.6)
      accent.rotation.set(0.35, 0.6 + time * 0.35, 0)
      accent.scale.setScalar(1.45 + open * 0.35)
      accentMaterial.emissiveIntensity = 0.75 + breath * 0.2 + open * 0.5
      glow.position.copy(accentPos)
      glow.position.z += 0.4
      glow.intensity = 38 + breath * 10 + open * 70
    }
    renderer.render(scene, camera)
  }

  const step = (dt: number): void => {
    time += dt
    shake += dt
    open += ((active ? 1 : 0) - open) * Math.min(1, dt * 7)
    lean.x += (lean.tx - lean.x) * Math.min(1, dt * 3)
    lean.y += (lean.ty - lean.y) * Math.min(1, dt * 3)

    for (const block of blocks) {
      if (time < block.delay) continue
      goal.copy(block.home)
      if (loose) {
        goal.x += Math.sin(time * 0.7 + block.seed[0] * 9) * 0.05
        goal.y += Math.sin(time * 0.8 + block.seed[1] * 9) * 0.05
        goal.z += Math.sin(time * 0.6 + block.seed[2] * 9) * 0.12
      } else if (block.ring) {
        // The 0 opens around what it was holding.
        goal.x += Math.sign(block.home.x) * 0.22 * open
        goal.y += Math.sign(block.home.y) * 0.3 * open
      }
      force.subVectors(goal, block.pos).multiplyScalar(SPRING)
      force.addScaledVector(block.vel, -DAMPING)
      repel(block.pos, block.seed[2])
      block.vel.addScaledVector(force, dt)
      block.pos.addScaledVector(block.vel, dt)
    }

    if (loose) {
      goal.lerpVectors(accentAway, accentHome, open)
      goal.y += Math.sin(time * 0.9) * 0.22 * (1 - open)
      goal.x += Math.cos(time * 0.6) * 0.16 * (1 - open)
    } else {
      goal.copy(accentHome)
      goal.y += Math.sin(time * 1.1) * 0.12
      goal.z += open * 2.4
    }
    force.subVectors(goal, accentPos).multiplyScalar(40)
    force.addScaledVector(accentVel, -9)
    if (loose && !active) repel(accentPos, 0.5)
    accentVel.addScaledVector(force, dt)
    accentPos.addScaledVector(accentVel, dt)
  }

  const loop = (now: number): void => {
    // Two short steps per frame keep the stiff springs stable.
    const elapsed = (now - last) / 1000
    const dt = Math.min(0.04, elapsed) / 2
    last = now
    if (maxRatio > 1) {
      slowFrames = elapsed > 0.03 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
      if (slowFrames > 40) {
        maxRatio = 1
        resize()
      }
    }
    step(dt)
    step(dt)
    draw()
    frame = requestAnimationFrame(loop)
  }

  /** Nothing moves with reduced motion: jump to the state and draw once. */
  const drawStill = (): void => {
    open = active ? 1 : 0
    accentPos.copy(loose && active ? accentHome : accentAway)
    if (!loose && active) accentPos.z = 2.4
    draw()
  }

  // --- Input -----------------------------------------------------------------------
  const onMove = (event: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    pointer.on = y >= 0 && y <= rect.height
    pointer.x = (x - view.w / 2) / view.unit - wall.userData.x
    pointer.y = (view.h / 2 - y) / view.unit - rig.position.y
    lean.tx = (x / view.w) * 2 - 1
    lean.ty = (y / view.h) * 2 - 1
  }
  const onLeave = (): void => {
    pointer.on = false
    lean.tx = lean.ty = 0
  }
  const onDown = (event: PointerEvent): void => {
    onMove(event)
    const target = event.target as Element | null
    if (!pointer.on || target?.closest("a, button, header, footer")) return
    if (!loose) {
      if (shake > 0.5) shake = 0
      return
    }
    for (const block of blocks) {
      const dx = block.pos.x - pointer.x
      const dy = block.pos.y - pointer.y
      const d = Math.hypot(dx, dy) + 0.4
      const kick = 34 * Math.exp(-d / 4.5)
      block.vel.x += (dx / d) * kick
      block.vel.y += (dy / d) * kick
      block.vel.z += kick * (0.5 + block.seed[2] * 0.5)
    }
  }
  // A finger has no hover: let go when it lifts.
  const onUp = (event: PointerEvent): void => {
    if (event.pointerType !== "mouse") onLeave()
  }
  if (!still) {
    window.addEventListener("pointermove", onMove, { passive: true })
    window.addEventListener("pointerdown", onDown, { passive: true })
    window.addEventListener("pointerup", onUp, { passive: true })
    window.addEventListener("pointercancel", onUp, { passive: true })
    document.documentElement.addEventListener("pointerleave", onLeave)
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect()
    const box = slot.getBoundingClientRect()
    const w = rect.width || 1
    const h = rect.height || 1
    const unit = Math.max(8, Math.min(box.width / FIT.w, box.height / FIT.h))
    view = { w, h, unit }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxRatio))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // At z = 0 one block measures `unit` px.
    camera.position.z = h / unit / 2 / Math.tan((FOV * Math.PI) / 360)
    camera.updateProjectionMatrix()
    const x = (box.left + box.width / 2 - rect.left - w / 2) / unit
    const y = (h / 2 - (box.top + box.height / 2 - rect.top)) / unit
    wall.userData.x = x
    rig.position.set(x, y - (loose ? 0.6 : 0.2), 0)
    sun.position.set(x - 7, y + 11, 18)
    sun.target.position.set(x, y, 0)
    if (still || !frame) draw()
  }
  resize()
  if (still) drawStill()

  return {
    setActive(next) {
      active = next
      if (still) drawStill()
    },
    resize,
    start() {
      if (frame || still) return
      last = performance.now()
      frame = requestAnimationFrame(loop)
    },
    stop() {
      cancelAnimationFrame(frame)
      frame = 0
    },
    dispose() {
      cancelAnimationFrame(frame)
      frame = 0
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerdown", onDown)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      document.documentElement.removeEventListener("pointerleave", onLeave)
      geometry.dispose()
      material.dispose()
      accentMaterial.dispose()
      wallGeometry.dispose()
      wallMaterial.dispose()
      mesh.dispose()
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}
