import type { Language } from "@/lib/i18n"
import type { SiteEvent } from "@/lib/site-stats"

// Set in the browser that opens the admin panel, so the owner's own visits
// aren't counted.
const OWNER_KEY = "stats-owner"

export function markOwner(): void {
  try {
    window.localStorage.setItem(OWNER_KEY, "1")
  } catch {
    // Storage blocked: their visits count, nothing else changes.
  }
}

function isOwner(): boolean {
  try {
    return window.localStorage.getItem(OWNER_KEY) !== null
  } catch {
    return false
  }
}

/** Adds to the daily totals (lib/site-stats.ts). Never fails or waits. */
export function track(event: SiteEvent, language: Language): void {
  if (navigator.webdriver || isOwner()) return
  void fetch("/api/stats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, language }),
    keepalive: true,
  }).catch(() => undefined)
}
