import type { Metadata } from "next"

import { StatusScreen } from "@/components/status-screen"

export const metadata: Metadata = { title: "Page not found" }

export default function NotFound(): React.ReactElement {
  return <StatusScreen code="404" />
}
