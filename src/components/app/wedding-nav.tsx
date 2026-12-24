"use client"

import Link from "next/link"
import { useParams, usePathname } from "next/navigation"
import {
  BarChart3,
  CalendarHeart,
  Calculator,
  Handshake,
  LayoutDashboard,
  ListChecks,
  Receipt,
  Settings,
  Wallet,
  WalletCards,
} from "lucide-react"

import { messages } from "@/i18n/messages"
import { cn } from "@/lib/utils"

const items = [
  { href: "", label: messages.nav.overview, icon: LayoutDashboard },
  { href: "/budget", label: messages.nav.budget, icon: Wallet },
  { href: "/budget/calculator", label: messages.nav.calculator, icon: Calculator },
  { href: "/events", label: messages.nav.events, icon: CalendarHeart },
  { href: "/bookings", label: messages.nav.bookings, icon: Handshake },
  { href: "/expenses", label: messages.nav.expenses, icon: Receipt },
  { href: "/payments", label: messages.nav.payments, icon: WalletCards },
  { href: "/checklist", label: messages.nav.checklist, icon: ListChecks },
  { href: "/reports", label: messages.nav.reports, icon: BarChart3 },
  { href: "/settings", label: messages.nav.settings, icon: Settings },
]

export function WeddingNav() {
  const { weddingId } = useParams<{ weddingId: string }>()
  const pathname = usePathname()
  const base = `/w/${weddingId}`

  const isActive = (href: string) => {
    const full = base + href
    if (href === "") return pathname === base
    if (href === "/budget") return pathname === full
    return pathname === full || pathname.startsWith(full + "/")
  }

  return (
    <>
      {/* Desktop sidebar */}
      <nav aria-label="Wedding sections" className="hidden lg:block">
        <ul className="flex flex-col gap-0.5">
          {items.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={base + href}
                aria-current={isActive(href) ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  isActive(href) && "bg-accent text-accent-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {/* Mobile: horizontally scrollable tabs */}
      <nav aria-label="Wedding sections" className="-mx-4 overflow-x-auto border-b bg-card px-2 lg:hidden">
        <ul className="flex gap-1 py-2">
          {items.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={base + href}
                aria-current={isActive(href) ? "page" : undefined}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground",
                  isActive(href) && "bg-primary text-primary-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
