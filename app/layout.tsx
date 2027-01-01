import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { SiteChrome } from "@/components/site-chrome"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { LanguageProvider } from "@/components/language-provider"
import { SITE_URL } from "@/lib/content"
import { getRequestLanguage } from "@/lib/request-language"
import { cn } from "@/lib/utils"

const fontSans = Geist({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "amvsoft.tech · Full-stack engineer, AI-first",
    template: "%s · amvsoft.tech",
  },
  description:
    "Full-stack engineer designing and shipping AI-native software from the inference layer to the last interaction.",
  icons: {
    icon: "/assets/favico.svg",
  },
  // Google Search Console ownership: removing it can revoke the verification.
  verification: { google: "yv64E5NlmB8QU7pVmRK56KQzZ7pmawVsdCjZFjStXPo" },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f4" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1916" },
  ],
}

type RootLayoutProps = Readonly<{
  children: React.ReactNode
}>

export default async function RootLayout({ children }: RootLayoutProps) {
  const language = await getRequestLanguage()
  return (
    <html
      lang={language}
      suppressHydrationWarning
      className={cn(
        "font-sans antialiased",
        fontSans.variable,
        fontMono.variable
      )}
    >
      <body>
        <LanguageProvider initialLanguage={language}>
          <SiteChrome>
            <SiteHeader />
          </SiteChrome>
          {children}
          <SiteChrome>
            <SiteFooter />
          </SiteChrome>
        </LanguageProvider>
      </body>
    </html>
  )
}
