"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import type { StatusCode, StatusScene } from "@/components/widgets/status-scene"
import { homeHref } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useReducedMotion } from "@/lib/use-reduced-motion"

/*
 * Full-screen 404 and 403. The number is a 3D scene (widgets/status-scene.ts)
 * that reacts to the pointer and to the main action; until it loads, and
 * without WebGL, the same number stands there as plain type.
 */

const CONTENT = {
  "404": {
    title: "This page is missing",
    body: "The link may have changed or the address may have a typo.",
    primary: { label: "Back to home", href: "" },
    secondary: { label: "See the work", href: "#work" },
  },
  "403": {
    title: "This area is private",
    body: "You need the admin token to come in.",
    primary: { label: "Enter the token", href: "/admin/intro" },
    secondary: { label: "Back to home", href: "" },
  },
} as const

const noSubscribe = (): (() => void) => () => undefined
function readPath(): string {
  try {
    return decodeURI(window.location.pathname)
  } catch {
    return window.location.pathname
  }
}

export function StatusScreen({
  code,
}: {
  code: StatusCode
}): React.ReactElement {
  const { language, t } = useLanguage()
  const reducedMotion = useReducedMotion()
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const slotRef = React.useRef<HTMLDivElement>(null)
  const sceneRef = React.useRef<StatusScene | null>(null)
  const [live, setLive] = React.useState(false)
  // The server renders one page for every missing address, so the address is
  // only known in the browser.
  const path = React.useSyncExternalStore(noSubscribe, readPath, () => "")

  const dark = code === "403"
  const content = CONTENT[code]
  // "" and "#section" are on the home page, in the visitor's language.
  const hrefFor = (href: string): string =>
    href.startsWith("/") ? href : `${homeHref(language)}${href}`

  React.useEffect(() => {
    const canvas = canvasRef.current
    const slot = slotRef.current
    if (!canvas || !slot) return
    let disposed = false
    let cleanup = (): void => undefined

    void import("@/components/widgets/status-scene")
      .then(({ createStatusScene }) => {
        if (disposed) return
        const scene = createStatusScene({
          canvas,
          slot,
          code,
          still: !!reducedMotion,
        })
        if (!scene) return
        sceneRef.current = scene
        let visible = true
        const sync = (): void => {
          if (visible && !document.hidden) scene.start()
          else scene.stop()
        }
        const ro = new ResizeObserver(() => scene.resize())
        ro.observe(canvas)
        ro.observe(slot)
        const io = new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting
          sync()
        })
        io.observe(canvas)
        document.addEventListener("visibilitychange", sync)
        setLive(true)
        cleanup = () => {
          ro.disconnect()
          io.disconnect()
          document.removeEventListener("visibilitychange", sync)
          scene.dispose()
          sceneRef.current = null
        }
      })
      // The plain number stays up if the scene can't load.
      .catch(() => undefined)

    return () => {
      disposed = true
      cleanup()
    }
  }, [code, reducedMotion])

  const hint = {
    onPointerEnter: () => sceneRef.current?.setActive(true),
    onPointerLeave: () => sceneRef.current?.setActive(false),
    onFocus: () => sceneRef.current?.setActive(true),
    onBlur: () => sceneRef.current?.setActive(false),
  }

  return (
    <main
      className={cn(
        "relative isolate flex min-h-svh flex-col overflow-hidden select-none",
        dark ? "bg-ink text-canvas" : "bg-canvas text-ink"
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 -z-10 h-full w-full transition-opacity duration-500",
          live ? "opacity-100" : "opacity-0"
        )}
      />

      <div
        ref={slotRef}
        aria-hidden
        className={cn(
          "mx-auto flex min-h-[260px] w-full max-w-[1320px] flex-1 items-center justify-center px-3 sm:px-8",
          dark ? "mt-6" : "mt-16"
        )}
      >
        <span
          className={cn(
            "text-[clamp(9rem,36vw,30rem)] leading-none font-semibold tracking-[-0.06em] tabular-nums transition-opacity duration-300",
            live && "opacity-0"
          )}
        >
          {code}
        </span>
      </div>

      <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-end justify-between gap-x-12 gap-y-7 px-6 pb-10 sm:px-10 sm:pb-14">
        <div className="min-w-0 flex-1 basis-[320px]">
          <h1 className="text-[clamp(2.25rem,5.2vw,4.25rem)] leading-[1] tracking-[-0.04em] text-balance">
            {t(content.title)}
          </h1>
          <p
            className={cn(
              "mt-4 max-w-[52ch] text-base leading-[1.5]",
              dark ? "text-canvas/75" : "text-body"
            )}
          >
            {!dark && path ? (
              <>
                {t("There is nothing at")}{" "}
                <span className="font-mono text-[0.92em] break-all text-ink select-text">
                  {path.length > 60 ? `${path.slice(0, 60)}…` : path}
                </span>
                .{" "}
              </>
            ) : null}
            {t(content.body)}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 max-sm:w-full">
          <Link
            href={hrefFor(content.primary.href)}
            {...hint}
            className={cn(
              "flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-[15px] font-medium whitespace-nowrap text-on-primary transition-colors hover:bg-primary-active focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:flex-1 max-sm:px-3",
              dark
                ? "focus-visible:outline-canvas"
                : "focus-visible:outline-ink"
            )}
          >
            {dark ? null : (
              <ArrowLeftIcon size={16} weight="bold" aria-hidden />
            )}
            {t(content.primary.label)}
            {dark ? (
              <ArrowRightIcon size={16} weight="bold" aria-hidden />
            ) : null}
          </Link>
          <Link
            href={hrefFor(content.secondary.href)}
            className={cn(
              "flex h-12 items-center justify-center rounded-lg border px-5 text-[15px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:flex-1 max-sm:px-3",
              dark
                ? "border-canvas/30 bg-ink/60 hover:border-canvas focus-visible:outline-canvas"
                : "border-hairline-strong bg-surface-card hover:border-ink focus-visible:outline-ink"
            )}
          >
            {t(content.secondary.label)}
          </Link>
        </div>
      </div>
    </main>
  )
}
