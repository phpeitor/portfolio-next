import type { MetadataRoute } from "next"

import { SITE_URL } from "@/lib/content"

// /admin is not listed on purpose: its pages say "noindex", and a crawler has
// to be able to read them to obey it.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
