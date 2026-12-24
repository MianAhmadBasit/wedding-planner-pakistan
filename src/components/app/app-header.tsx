import Link from "next/link"
import { Bell, LogOut } from "lucide-react"

import { Logo } from "@/components/app/public-header"
import { Button } from "@/components/ui/button"
import { signOut } from "@/features/auth/actions"
import { getCurrentUser } from "@/lib/authz"
import { createClient } from "@/lib/supabase/server"

/** Signed-in top bar. Reads cookies, so render it inside <Suspense>. */
export async function AppHeader() {
  const user = await getCurrentUser()
  let unread = 0
  if (user) {
    const supabase = await createClient()
    await supabase.rpc("refresh_my_notifications")
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
    unread = count ?? 0
  }
  return (
    <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur">
      <div className="flex h-14 items-center justify-between gap-3 px-4">
        <Logo />
        {user ? (
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard">My weddings</Link>
            </Button>
            <Button asChild variant="ghost" size="icon" aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}>
              <Link href="/notifications" className="relative">
                <Bell />
                {unread > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </Link>
            </Button>
            <span className="hidden max-w-40 truncate px-2 text-sm text-muted-foreground md:inline" title={user.email}>
              {user.fullName ?? user.email}
            </span>
            <form action={signOut}>
              <Button type="submit" variant="ghost" size="sm" aria-label="Sign out">
                <LogOut />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </form>
          </div>
        ) : null}
      </div>
    </header>
  )
}

export function AppHeaderFallback() {
  return (
    <header className="sticky top-0 z-30 border-b bg-card/95">
      <div className="flex h-14 items-center px-4">
        <Logo />
      </div>
    </header>
  )
}
