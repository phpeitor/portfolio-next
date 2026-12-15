import type { Metadata } from "next"
import { forbidden } from "next/navigation"

// Everything under /admin that isn't a tool of its own answers 403, whether or
// not it exists. /admin/intro has its own route and asks for the token.
export const dynamic = "force-dynamic"
export const metadata: Metadata = {
  title: "Private area",
  robots: { index: false, follow: false },
}

export default function AdminFallback(): never {
  forbidden()
}
