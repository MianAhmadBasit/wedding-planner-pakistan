import type { MetadataRoute } from "next"

import { publicEnv } from "@/lib/env"

export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicEnv.siteUrl
  return [
    { url: `${base}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/wedding-budget-calculator`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/login`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/signup`, changeFrequency: "yearly", priority: 0.5 },
  ]
}
