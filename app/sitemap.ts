import type { MetadataRoute } from "next"

import { SITE_URL } from "@/lib/content"
import { LANGUAGES, homeAlternates, homeHref } from "@/lib/i18n"

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(
    Object.entries(homeAlternates).map(([code, path]) => [
      code,
      new URL(path, SITE_URL).href,
    ])
  )
  return LANGUAGES.map((language) => ({
    url: `${SITE_URL}${homeHref(language)}`,
    alternates: { languages },
  }))
}
