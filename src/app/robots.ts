import type { MetadataRoute } from "next"

import { publicEnv } from "@/lib/env"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/wedding-budget-calculator"],
      disallow: ["/dashboard", "/w/", "/weddings", "/onboarding", "/account", "/admin", "/invite", "/notifications", "/pending"],
    },
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
  }
}
