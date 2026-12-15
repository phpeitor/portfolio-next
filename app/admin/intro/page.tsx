import type { Metadata } from "next"

import { IntroAdmin } from "@/components/intro-admin"

// Private tool: reachable by URL only, and useless without the admin token.
export const metadata: Metadata = {
  title: "Intro calls",
  robots: { index: false, follow: false },
}

export default function IntroAdminPage(): React.ReactElement {
  return <IntroAdmin />
}
