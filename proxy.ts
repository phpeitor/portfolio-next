import { NextResponse, type NextRequest } from "next/server"

import { LANGUAGE_COOKIE, homeHref, languageOfPath } from "@/lib/i18n"
import { LANGUAGE_HEADER, preferredLanguage } from "@/lib/request-language"

/**
 * The home page lives at /en, /es and /de, so each language can be indexed
 * and shared. "/" sends visitors to theirs; on the others, the address decides
 * the language and is passed on to the root layout, which can't see it.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl
  const language = languageOfPath(pathname)
  if (language) {
    const headers = new Headers(request.headers)
    headers.set(LANGUAGE_HEADER, language)
    return NextResponse.next({ request: { headers } })
  }
  const target = preferredLanguage(
    request.cookies.get(LANGUAGE_COOKIE)?.value,
    request.headers.get("accept-language")
  )
  // Temporary and uncached: the answer depends on who asks.
  return NextResponse.redirect(
    new URL(`${homeHref(target)}${search}`, request.url),
    {
      status: 307,
      headers: {
        "Cache-Control": "no-store",
        Vary: "Accept-Language, Cookie",
      },
    }
  )
}

export const config = { matcher: ["/", "/en", "/es", "/de"] }
