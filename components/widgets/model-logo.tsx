import * as React from "react"
import {
  DotsThreeIcon,
  GoogleLogo,
  MetaLogo,
  OpenAiLogo,
} from "@phosphor-icons/react"

import { cn } from "@/lib/utils"

// Monochrome vendor marks for the token-usage widget. Phosphor ships OpenAI,
// Google and Meta; Anthropic is drawn inline; any other vendor falls back to a
// monogram so new providers from the rankings feed never render blank.

function AnthropicMark({ size }: { size: number }): React.ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden
    >
      <path d="M17.304 3.541h-3.672l6.696 16.918H24Zm-10.608 0L0 20.459h3.744l1.37-3.553h7.005l1.369 3.553h3.744L10.536 3.541Zm-.372 10.223 2.292-5.946 2.291 5.946Z" />
    </svg>
  )
}

const MONOGRAMS: Record<string, string> = {
  Mistral: "M",
  xAI: "x",
  DeepSeek: "DS",
  Qwen: "Q",
  Moonshot: "K",
  "Z.ai": "Z",
  MiniMax: "MM",
}

function monogram(vendor: string): string {
  return MONOGRAMS[vendor] ?? vendor.replace(/[^a-z0-9]/gi, "").slice(0, 2)
}

type Props = {
  vendor: string
  size?: number
  className?: string
}

export function ModelLogo({
  vendor,
  size = 20,
  className,
}: Props): React.ReactElement {
  const icon = Math.round(size * 0.6)
  let mark: React.ReactNode

  switch (vendor) {
    case "Anthropic":
      mark = <AnthropicMark size={icon} />
      break
    case "OpenAI":
      mark = <OpenAiLogo size={icon} weight="fill" aria-hidden />
      break
    case "Google":
      mark = <GoogleLogo size={icon} weight="bold" aria-hidden />
      break
    case "Meta":
      mark = <MetaLogo size={icon} weight="bold" aria-hidden />
      break
    case "other":
    case "Other":
      mark = <DotsThreeIcon size={icon} weight="bold" aria-hidden />
      break
    default:
      mark = (
        <span
          className="font-mono leading-none font-semibold tracking-[-0.04em]"
          style={{ fontSize: Math.max(8, Math.round(size * 0.4)) }}
        >
          {monogram(vendor)}
        </span>
      )
  }

  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-overlay-cream/15 bg-overlay-ink/70 text-overlay-cream",
        className
      )}
    >
      {mark}
    </span>
  )
}
