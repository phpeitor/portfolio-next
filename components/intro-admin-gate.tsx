"use client"

import * as React from "react"
import Image from "next/image"
import { motion } from "motion/react"
import { ArrowRightIcon, EyeIcon, EyeSlashIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { PlumeEmbers } from "@/components/widgets/plume-embers"
import { PlumeFlames } from "@/components/widgets/plume-flames"
import { cn } from "@/lib/utils"
import cover from "@/public/assets/contact-cover-image.png"

/*
 * Token screen of /admin/intro: the portrait from the About band at full
 * strength, its plume alive and carrying the stack icons. He looks to the
 * left, so the form sits on that side, in his line of sight; on narrow or
 * upright screens (no `side:` variant, see globals.css) it goes below him.
 */

// Shared by the photo and both animated layers so they line up exactly.
const LAYER =
  "pointer-events-none absolute inset-0 h-full w-full object-cover object-[18%_top] side:left-[42%] side:w-[58%] side:object-left-top side:[mask-image:linear-gradient(to_right,transparent,#000_16%)]"

type Props = {
  /** Already translated; empty when there is nothing to report. */
  error: string
  checking: boolean
  onSubmit: (token: string) => void
}

export function IntroAdminGate({
  error,
  checking,
  onSubmit,
}: Props): React.ReactElement {
  const { t } = useLanguage()
  const [live, setLive] = React.useState(false)
  const [shown, setShown] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)
  // Submitted with nothing in it.
  const [empty, setEmpty] = React.useState(false)
  // Typing again clears the last error until the next submit.
  const [edited, setEdited] = React.useState(false)
  const message = empty
    ? t("Enter the token to continue.")
    : edited
      ? ""
      : error
  const invalid = message !== ""

  return (
    <main className="relative isolate flex min-h-svh items-end overflow-hidden bg-[#eeded2] side:items-center">
      <div aria-hidden className="absolute inset-0 -z-10">
        <Image
          src={cover}
          alt=""
          placeholder="blur"
          priority
          sizes="100vw"
          className={LAYER}
        />
        <PlumeFlames
          src={cover.src}
          photoOpacity={1}
          onReady={() => setLive(true)}
          className={cn(
            LAYER,
            "transition-opacity duration-700",
            live ? "opacity-100" : "opacity-0"
          )}
        />
        <PlumeEmbers bubbleEvery={1.5} bubbleMax={9} className={LAYER} />
        {/* Small screens: melt the torso into the paper, behind the form. */}
        <div className="absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-t from-[#eeded2] from-70% to-transparent side:hidden" />
      </div>

      <div className="mx-auto w-full max-w-[1320px] px-6 pb-10 sm:px-10 side:grid side:grid-cols-12 side:py-16">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-[440px] side:col-span-6 side:mx-0 lg:side:col-span-5"
        >
          <h1 className="text-[clamp(2.5rem,5vw,4.25rem)] leading-[0.98] tracking-[-0.04em] text-balance text-ink">
            {t("Intro calls")}
          </h1>
          <p className="mt-4 max-w-[34ch] text-base leading-[1.5] text-body-strong/80">
            {t("Enter the admin token to manage the reservations.")}
          </p>

          <form
            className="mt-8"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              const value = new FormData(event.currentTarget).get("token")
              const token = typeof value === "string" ? value.trim() : ""
              setEmpty(!token)
              setEdited(false)
              inputRef.current?.focus()
              if (token) onSubmit(token)
            }}
          >
            <label
              htmlFor="admin-token"
              className={cn(
                "text-sm font-medium transition-colors",
                invalid ? "text-destructive" : "text-ink"
              )}
            >
              {t("Admin token")}
            </label>
            <div
              className={cn(
                "mt-2 flex h-14 items-center gap-1 rounded-xl border bg-surface-card pr-1.5 pl-4 shadow-[0_18px_40px_-24px_rgba(96,54,22,0.55)] transition-[border-color,box-shadow] focus-within:ring-4",
                invalid
                  ? "border-destructive focus-within:ring-destructive/15"
                  : "border-transparent focus-within:border-primary focus-within:ring-primary/15"
              )}
            >
              <input
                ref={inputRef}
                id="admin-token"
                name="token"
                type={shown ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                autoFocus
                aria-required
                aria-invalid={invalid || undefined}
                onChange={() => {
                  setEmpty(false)
                  setEdited(true)
                }}
                aria-describedby="admin-token-error"
                className="h-full min-w-0 flex-1 bg-transparent font-mono text-[15px] text-ink outline-none"
              />
              <button
                type="button"
                aria-label={shown ? t("Hide token") : t("Show token")}
                onClick={() => setShown((value) => !value)}
                className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-ink transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
              >
                {shown ? <EyeSlashIcon size={18} /> : <EyeIcon size={18} />}
              </button>
              <button
                type="submit"
                disabled={checking}
                className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {checking ? t("Checking…") : t("Unlock")}
                <ArrowRightIcon size={15} weight="bold" aria-hidden />
              </button>
            </div>
            <p
              id="admin-token-error"
              aria-live="polite"
              className="mt-3 min-h-5 text-sm font-medium text-destructive"
            >
              {message}
            </p>
          </form>
        </motion.div>
      </div>
    </main>
  )
}
