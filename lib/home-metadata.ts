import type { Metadata } from "next"

import {
  HOME_DESCRIPTION,
  HOME_TITLE,
  LANGUAGES,
  homeAlternates,
  homeHref,
  translate,
  type Language,
} from "@/lib/i18n"

const OG_LOCALES: Record<Language, string> = {
  en: "en_US",
  es: "es_PE",
  de: "de_DE",
}

export function homeMetadata(language: Language): Metadata {
  const title = translate(HOME_TITLE, language)
  const description = translate(HOME_DESCRIPTION, language)
  const url = homeHref(language)
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: homeAlternates },
    openGraph: {
      title,
      description,
      url,
      siteName: "amvsoft.tech",
      locale: OG_LOCALES[language],
      alternateLocale: LANGUAGES.filter((code) => code !== language).map(
        (code) => OG_LOCALES[code]
      ),
      type: "website",
      images: [{ url: "/og.jpg", width: 1200, height: 708, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      creator: "@amvsoftech",
      images: ["/og.jpg"],
    },
  }
}
