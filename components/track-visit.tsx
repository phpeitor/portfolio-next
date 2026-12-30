"use client"

import * as React from "react"

import { useLanguage } from "@/components/language-provider"
import { track } from "@/lib/track"

/** Counts the visit once per page load, in the language it opened in. */
export function TrackVisit(): null {
  const { language } = useLanguage()
  const sent = React.useRef(false)
  React.useEffect(() => {
    if (sent.current) return
    sent.current = true
    track("visit", language)
  }, [language])
  return null
}
