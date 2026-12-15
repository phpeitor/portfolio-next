"use client"

import * as React from "react"
import { useReducedMotion } from "motion/react"

import { cn } from "@/lib/utils"
import {
  IMG_H,
  IMG_W,
  igniteProgress,
  trackPointer,
} from "@/lib/plume-geometry"

// Brings the ink/flame plume of contact-cover-image.png to life in WebGL:
//  - the plume (only) is warped by rising flow noise: tips lick, base breathes;
//  - it "ignites" as it scrolls into view: more motion, fire colours, and a
//    short flare the first time;
//  - the pointer stirs a vortex in the flames with a warm halo;
//  - opacity is per pixel: the person and paper keep the faded editorial look
//    (base opacity per breakpoint) while the plume burns at near full strength.
// Face, cap and shoulders are masked out and never move.
//
// The canvas keeps the photo's aspect ratio and gets the same object-fit /
// object-position classes as the <Image>, so it lines up at every breakpoint.

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`

const FRAG = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_time;
uniform float u_ignite;
uniform float u_flare;
uniform float u_base;
uniform vec2 u_mouse;
uniform float u_mstr;
varying vec2 v_uv;

const vec2 IMG = vec2(${IMG_W}.0, ${IMG_H}.0);
const vec3 PAPER = vec3(0.933, 0.873, 0.822);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.0);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 p = v_uv * IMG;
  float t = u_time;
  float ig = clamp(u_ignite, 0.0, 1.0);
  float energy = ig + u_flare;

  // The person stays still: head + cap, face, everything below the collar.
  float head = smoothstep(0.95, 1.3, length((p - vec2(640.0, 1010.0)) / vec2(360.0, 430.0)));
  float face = smoothstep(0.9, 1.25, length((p - vec2(420.0, 900.0)) / vec2(190.0, 270.0)));
  float w = min(head, face) * smoothstep(1150.0, 950.0, p.y);

  float tip = smoothstep(720.0, 60.0, p.y);
  float amp = mix(mix(4.0, 12.0, tip), mix(10.0, 44.0, tip), energy) * w;
  float speed = mix(0.22, 0.5, ig) + u_flare * 0.4;

  vec2 q = p / 260.0;
  vec2 flow = vec2(fbm(q + vec2(0.0, t * speed)),
                   fbm(q + vec2(5.2, t * speed + 1.3))) - 0.5;
  vec2 q2 = p / 110.0 + flow * 1.8 + vec2(t * 0.08, t * speed * 2.0);
  vec2 lick = vec2(fbm(q2), fbm(q2 + vec2(3.1, 7.7))) - 0.5;
  vec2 off = (flow * 1.1 + lick * 0.8) * amp;
  off.y += (fbm(q * 0.7 + vec2(2.0, t * speed * 1.6)) - 0.5) * amp * 0.7;

  // Pointer: a soft vortex that stirs the flames.
  vec2 dm = p - u_mouse;
  float r = length(dm) + 1.0;
  float fall = exp(-(r * r) / (300.0 * 300.0)) * u_mstr;
  off += (vec2(-dm.y, dm.x) / r * 70.0 - dm / r * 28.0) * fall * w;

  vec3 col = texture2D(u_tex, clamp((p + off) / IMG, 0.0, 1.0)).rgb;

  // How much "plume" this pixel is (ignores the paper grain).
  float plume = smoothstep(0.05, 0.32, length(col - PAPER)) * w;

  // Fire: tint the plume from ink-amber toward glowing orange/gold, flickering.
  float flick = fbm(p / 360.0 + vec2(0.0, t * (0.7 + ig * 0.8)));
  vec3 fire = mix(vec3(0.86, 0.32, 0.06), vec3(1.0, 0.74, 0.3),
                  smoothstep(0.35, 0.85, flick + tip * 0.25));
  float heat = clamp(plume * energy * (0.45 + 0.75 * flick), 0.0, 1.0);
  col = mix(col, clamp(col * fire * 1.55, 0.0, 1.0), heat * 0.75);

  // Warm halo around the pointer.
  col = mix(col, vec3(0.98, 0.56, 0.16), fall * 0.38 * w);

  // Per-pixel opacity: person/paper faded, plume vivid.
  float a = mix(u_base, 0.94,
                clamp(plume * (0.35 + 0.6 * ig) + heat * 0.25 + fall * 0.35 * w, 0.0, 1.0));
  gl_FragColor = vec4(col * a, a);
}`

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/** Same faded look as the static photo: 25% / 30% (sm) / 40% (lg). */
function baseOpacity(): number {
  if (window.matchMedia("(min-width: 1024px)").matches) return 0.4
  if (window.matchMedia("(min-width: 640px)").matches) return 0.3
  return 0.25
}

type Props = {
  src: string
  className?: string
  /** Called once the animated layer has drawn its first frame. */
  onReady?: () => void
}

export function PlumeFlames({ src, className, onReady }: Props) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const onReadyRef = React.useRef(onReady)
  React.useEffect(() => {
    onReadyRef.current = onReady
  }, [onReady])

  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || prefersReducedMotion) return
    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    })
    if (!gl) return

    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    const program = gl.createProgram()
    if (!vs || !fs || !program) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    )
    const aPos = gl.getAttribLocation(program, "a_pos")
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
    const u = {
      time: gl.getUniformLocation(program, "u_time"),
      ignite: gl.getUniformLocation(program, "u_ignite"),
      flare: gl.getUniformLocation(program, "u_flare"),
      base: gl.getUniformLocation(program, "u_base"),
      mouse: gl.getUniformLocation(program, "u_mouse"),
      mstr: gl.getUniformLocation(program, "u_mstr"),
    }

    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

    let base = baseOpacity()
    const resize = () => {
      const cover = Math.max(
        canvas.clientWidth / IMG_W,
        canvas.clientHeight / IMG_H
      )
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const scale = Math.min(1, Math.max(0.25, cover * dpr))
      canvas.width = Math.round(IMG_W * scale)
      canvas.height = Math.round(IMG_H * scale)
      gl.viewport(0, 0, canvas.width, canvas.height)
      base = baseOpacity()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    // Animated state, eased every frame.
    let ignite = 0
    let flare = 0
    let flared = false
    const mouse = { x: -9999, y: -9999 }
    let target: { x: number; y: number } | null = null
    let mstr = 0
    const untrack = trackPointer(canvas, (point) => {
      target = point
    })

    let loaded = false
    let announced = false
    let frame = 0
    let visible = false
    let cancelled = false
    let last = performance.now()
    const t0 = last

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now

      const goal = igniteProgress(canvas)
      ignite += (goal - ignite) * Math.min(1, dt * 2.2)
      if (!flared && ignite > 0.7) {
        flared = true
        flare = 0.9
      }
      flare = Math.max(0, flare - dt * 0.55)

      if (target) {
        if (mstr < 0.01) {
          mouse.x = target.x
          mouse.y = target.y
        }
        mouse.x += (target.x - mouse.x) * Math.min(1, dt * 7)
        mouse.y += (target.y - mouse.y) * Math.min(1, dt * 7)
      }
      mstr += ((target ? 1 : 0) - mstr) * Math.min(1, dt * 3)

      gl.uniform1f(u.time, (now - t0) / 1000)
      gl.uniform1f(u.ignite, ignite)
      gl.uniform1f(u.flare, flare)
      gl.uniform1f(u.base, base)
      gl.uniform2f(u.mouse, mouse.x, mouse.y)
      gl.uniform1f(u.mstr, mstr)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      if (!announced) {
        announced = true
        onReadyRef.current?.()
      }
      frame = requestAnimationFrame(draw)
    }
    const start = () => {
      if (frame || !loaded || !visible || document.hidden) return
      last = performance.now()
      frame = requestAnimationFrame(draw)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }

    const image = new Image()
    image.decoding = "async"
    image.onload = () => {
      if (cancelled) return
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      loaded = true
      start()
    }
    image.src = src

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) start()
      else stop()
    })
    io.observe(canvas)
    const onVisibility = () => (document.hidden ? stop() : start())
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      cancelled = true
      stop()
      untrack()
      io.disconnect()
      ro.disconnect()
      document.removeEventListener("visibilitychange", onVisibility)
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [src, prefersReducedMotion])

  if (prefersReducedMotion) return null

  return (
    <canvas
      ref={canvasRef}
      width={IMG_W / 4}
      height={IMG_H / 4}
      aria-hidden
      className={cn("pointer-events-none", className)}
    />
  )
}
