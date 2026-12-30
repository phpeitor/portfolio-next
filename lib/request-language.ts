import { cookies, headers } from "next/headers"

import { LANGUAGE_COOKIE, LANGUAGES, type Language } from "@/lib/i18n"

const asLanguage = (value: string | undefined): Language | undefined =>
  LANGUAGES.find((code) => code === value)

/** Best supported match for an Accept-Language header, e.g. "es-PE,en;q=0.8". */
function fromAcceptLanguage(header: string): Language | undefined {
  return header
    .split(",")
    .map((entry) => {
      const [tag, ...params] = entry.trim().split(";")
      const q = params.find((param) => param.trim().startsWith("q="))
      return {
        language: asLanguage(tag.trim().toLowerCase().split("-")[0]),
        weight: q ? Number(q.trim().slice(2)) || 0 : 1,
      }
    })
    .filter((entry) => entry.language && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight)[0]?.language
}

/** The visitor's own choice if they made one; otherwise their browser's. */
export async function getRequestLanguage(): Promise<Language> {
  const chosen = asLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value)
  if (chosen) return chosen
  const accepted = (await headers()).get("accept-language") ?? ""
  return fromAcceptLanguage(accepted) ?? "en"
}
