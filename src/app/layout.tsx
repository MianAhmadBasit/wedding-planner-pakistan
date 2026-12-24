import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"

import { Toaster } from "@/components/ui/sonner"
import { messages } from "@/i18n/messages"
import { publicEnv } from "@/lib/env"

import "./globals.css"

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] })

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: {
    default: `${messages.app.name} — plan the wedding you can afford`,
    template: `%s · ${messages.app.name}`,
  },
  description: messages.app.tagline,
  openGraph: {
    type: "website",
    siteName: messages.app.name,
    title: messages.app.name,
    description: messages.app.tagline,
  },
}

export const viewport: Viewport = {
  themeColor: "#54243d",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" dir="ltr" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  )
}
