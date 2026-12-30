// POST /api/stats { event: "visit" | "open", language } → 204, always the
// same answer whether or not it counted. The totals are read through
// /api/intro/admin.
import { LANGUAGES } from "@/lib/i18n"
import { countEvent } from "@/lib/site-stats"

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|^$/i

export async function POST(request: Request): Promise<Response> {
  const done = new Response(null, { status: 204 })
  const agent = request.headers.get("user-agent") ?? ""
  const site = request.headers.get("sec-fetch-site")
  if (BOT.test(agent) || (site && site !== "same-origin")) return done

  const body: unknown = await request.json().catch(() => null)
  const { event, language } = (body ?? {}) as {
    event?: unknown
    language?: unknown
  }
  const known = LANGUAGES.find((code) => code === language)
  if (!known || (event !== "visit" && event !== "open")) {
    return new Response(null, { status: 400 })
  }
  const address = request.headers.get("x-real-ip") ?? "unknown"
  try {
    await countEvent(event, known, address, agent)
  } catch (error) {
    console.error(`site stats not saved: ${(error as Error).name}`)
  }
  return done
}
