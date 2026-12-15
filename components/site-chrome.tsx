"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

/**
 * The public site's header and footer. Private tools under /admin are their
 * own screens, so the site chrome is left out there.
 */
export function SiteChrome({
  children,
}: {
  children: React.ReactNode
}): React.ReactElement | null {
  const pathname = usePathname()
  if (pathname?.startsWith("/admin")) return null
  return <>{children}</>
}
