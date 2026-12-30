"use client"

import * as React from "react"

import { BookIntro } from "@/components/book-intro"
import { cn } from "@/lib/utils"

// Sections with a booking button of their own, plus the footer: the bar steps
// aside while any of them is on screen.
const HIDE_OVER = ["#hero", "#contact", "footer"]

/** Booking button pinned to the bottom of phones and tablets. */
export function MobileBookBar(): React.ReactElement {
  const [visible, setVisible] = React.useState(false)

  React.useEffect(() => {
    const onScreen = new Set<Element>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) onScreen.add(entry.target)
        else onScreen.delete(entry.target)
      }
      setVisible(onScreen.size === 0)
    })
    for (const selector of HIDE_OVER) {
      const element = document.querySelector(selector)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [])

  return (
    <div
      inert={!visible}
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-canvas/90 px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur transition-[translate,opacity] duration-300 lg:hidden",
        visible ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
      )}
    >
      <BookIntro className="h-11 w-full rounded-md border-transparent bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-active hover:text-on-primary aria-expanded:bg-primary-active aria-expanded:text-on-primary" />
    </div>
  )
}
