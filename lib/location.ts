// ─────────────────────────────────────────────────────────────────────────
// Visitor geolocation (server-side)
//
// Resolves *where the visitor is* so the hero's locator strip can show their
// city, their local weather, and their time. Runs on the server and degrades
// gracefully through three tiers:
//
//   1. Production on Vercel → free geo headers present on every request
//      (x-vercel-ip-city / -latitude / -longitude / -timezone / -country).
//   2. Self-hosted behind a reverse proxy (no Vercel headers) → the visitor's
//      IP, as forwarded by the proxy, looked up on ipapi.co (free, no key).
//      Each IP is cached for a day and the call is capped at 1.5s. In local
//      dev there is no public visitor IP, so it geolocates the dev machine.
//   3. Both unavailable → a hard-coded fallback (Lima, PE).
// ─────────────────────────────────────────────────────────────────────────
import { isIP } from "node:net"

import { headers } from "next/headers"

export type GeoLocation = {
  /** Lower-case city name; the locator uppercases it via CSS. */
  city: string
  /** Lower-case country code shown after the city (e.g. "in"). */
  region: string
  latitude: number
  longitude: number
  /** IANA timezone name (e.g. "America/Lima") — used for the weather fetch. */
  timezone: string
}

// Tier 3 — used when neither the Vercel headers nor the IP lookup resolve.
const FALLBACK: GeoLocation = {
  city: "lima",
  region: "pe",
  latitude: -12.0775,
  longitude: -77.0955,
  timezone: "America/Lima",
}

const LOOKUP_REVALIDATE_SECONDS = 60 * 60 * 24
const LOOKUP_TIMEOUT_MS = 1500

const PRIVATE_IP =
  /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:)/i

// The visitor's public IP as reported by the reverse proxy. `x-real-ip` is
// set by the proxy itself; the first `x-forwarded-for` entry is the fallback.
// Returns null for missing, malformed, or private/loopback addresses.
function getVisitorIp(h: Headers): string | null {
  const ip = (
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0] ??
    ""
  )
    .trim()
    .replace(/^::ffff:/i, "")
  if (!isIP(ip) || PRIVATE_IP.test(ip)) return null
  return ip
}

export async function getLocation(): Promise<GeoLocation> {
  // ── Tier 1: Vercel injects these headers on every production request. ──
  const h = await headers()
  const city = h.get("x-vercel-ip-city")
  const latitude = h.get("x-vercel-ip-latitude")
  const longitude = h.get("x-vercel-ip-longitude")

  if (city && latitude && longitude) {
    return {
      // Vercel RFC3986-encodes non-ASCII city names, so decode first.
      city: decodeURIComponent(city).toLowerCase(),
      region: (h.get("x-vercel-ip-country") ?? FALLBACK.region).toLowerCase(),
      latitude: Number(latitude),
      longitude: Number(longitude),
      timezone: h.get("x-vercel-ip-timezone") ?? FALLBACK.timezone,
    }
  }

  // ── Tier 2: look up the visitor's IP (or our own, in local dev). ──
  try {
    const ip = getVisitorIp(h)
    const res = await fetch(
      ip ? `https://ipapi.co/${ip}/json/` : "https://ipapi.co/json/",
      {
        // ipapi.co answers 429 to Node's default user agent, so name one.
        headers: { "User-Agent": "portfolio-locator/1.0" },
        next: { revalidate: LOOKUP_REVALIDATE_SECONDS },
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      }
    )
    if (res.ok) {
      const d = (await res.json()) as {
        city?: string
        country_code?: string
        latitude?: number
        longitude?: number
        timezone?: string
      }
      if (typeof d.latitude === "number" && typeof d.longitude === "number") {
        return {
          city: (d.city ?? FALLBACK.city).toLowerCase(),
          region: (d.country_code ?? FALLBACK.region).toLowerCase(),
          latitude: d.latitude,
          longitude: d.longitude,
          timezone: d.timezone ?? FALLBACK.timezone,
        }
      }
    }
  } catch {
    // Network blocked / rate-limited — fall through to the static default.
  }

  // ── Tier 3: hard fallback. ──
  return FALLBACK
}
