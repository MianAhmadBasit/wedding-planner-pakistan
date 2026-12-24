import Link from "next/link"
import { Heart } from "lucide-react"

import { Button } from "@/components/ui/button"
import { messages } from "@/i18n/messages"

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold text-primary">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Heart className="size-4" aria-hidden />
      </span>
      <span className="hidden sm:inline">{messages.app.name}</span>
      <span className="sm:hidden">WPP</span>
    </Link>
  )
}

export function PublicHeader() {
  return (
    <header className="border-b bg-card/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <Logo />
        <nav className="flex items-center gap-1 text-sm" aria-label="Main">
          <Button asChild variant="ghost" size="sm">
            <Link href="/wedding-budget-calculator">Budget calculator</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/signup">Get started</Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="mt-auto border-t bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between">
        <p>© {messages.app.name}. Indicative estimates only — always confirm prices with vendors.</p>
        <p>Prices shown are sample data until verified by our team.</p>
      </div>
    </footer>
  )
}
