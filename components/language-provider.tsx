"use client"

import * as React from "react"

import {
  LANGUAGE_COOKIE,
  HOME_TITLE,
  homeHref,
  languageOfPath,
  translate,
  type Language,
} from "@/lib/i18n"

type LanguageContextValue = {
  language: Language
  setLanguage: (language: Language) => void
  t: (value: string) => string
}

function rememberLanguage(language: Language): void {
  document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=31536000; samesite=lax`
}

const LanguageContext = React.createContext<LanguageContextValue | null>(null)

export function LanguageProvider({
  children,
  initialLanguage,
}: {
  children: React.ReactNode
  /** Language the server rendered in (lib/request-language.ts). */
  initialLanguage: Language
}): React.ReactElement {
  const [language, setLanguageState] = React.useState<Language>(initialLanguage)

  const setLanguage = React.useCallback((next: Language) => {
    setLanguageState(next)
    rememberLanguage(next)
    document.documentElement.lang = next
    // On the home page the address names the language: change it in place,
    // which keeps the scroll position and any open state.
    const { pathname, search, hash } = window.location
    if (languageOfPath(pathname)) {
      window.history.replaceState(null, "", `${homeHref(next)}${search}${hash}`)
      document.title = translate(HOME_TITLE, next)
    }
  }, [])

  const value = React.useMemo(
    () => ({ language, setLanguage, t: (text: string) => translate(text, language) }),
    [language, setLanguage]
  )

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage(): LanguageContextValue {
  const context = React.useContext(LanguageContext)
  if (!context) throw new Error("useLanguage must be used within LanguageProvider")
  return context
}
