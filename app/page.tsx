import { Suspense } from "react"
import type { Metadata } from "next"

import { Approach } from "@/components/approach"
import { Capabilities } from "@/components/capabilities"
import { Contact } from "@/components/contact"
import { Hero } from "@/components/hero"
import { MobileBookBar } from "@/components/mobile-book-bar"
import { PracticeStrip } from "@/components/practice-strip"
import { SelectedWork } from "@/components/selected-work"
import { Stack } from "@/components/stack"
import { LiveLocator } from "@/components/widgets/live-locator"
import { getLocation } from "@/lib/location"
import { getWeather } from "@/lib/weather"
import { getModelRankings } from "@/lib/model-rankings"

const title = "Full-stack engineer, AI-first"
const description =
  "Full-stack engineer designing and shipping AI-native software from the inference layer to the last interaction."

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "amvsoft.tech",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/og.jpg",
        width: 1200,
        height: 708,
        alt: title,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    creator: "@amvsoftech",
    images: ["/og.jpg"],
  },
}

// Resolves the visitor's location, then their weather — both server-side.
// Rendered inside <Suspense> so these per-request lookups stream in after the
// page shell instead of holding back the first byte.
async function HeroLocator(): Promise<React.ReactElement> {
  const location = await getLocation()
  const weather = await getWeather(location)
  return <LiveLocator location={location} weather={weather} />
}

export default async function Page(): Promise<React.ReactElement> {
  // Served from the Data Cache (1h), so this doesn't block on the network.
  const modelRankings = await getModelRankings()

  return (
    <main className="relative">
      <Hero
        locator={
          <Suspense fallback={null}>
            <HeroLocator />
          </Suspense>
        }
        modelRankings={modelRankings}
      />
      <PracticeStrip />
      <SelectedWork />
      <Capabilities />
      <Approach />
      <Stack />
      <Contact />
      <MobileBookBar />
    </main>
  )
}
