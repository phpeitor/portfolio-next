"use client"

import * as React from "react"

import {
  LANGUAGE_COOKIE,
  LANGUAGES,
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

  React.useEffect(() => {
    const stored = window.localStorage.getItem("language")
    // Choices made before the cookie existed live only in localStorage. Read
    // once after hydration, then copied to the cookie for the next visit.
    const next = LANGUAGES.find((code) => code === stored)
    if (!next) return
    rememberLanguage(next)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLanguageState(next)
    document.documentElement.lang = next
  }, [])

  const setLanguage = React.useCallback((next: Language) => {
    setLanguageState(next)
    window.localStorage.setItem("language", next)
    rememberLanguage(next)
    document.documentElement.lang = next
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
