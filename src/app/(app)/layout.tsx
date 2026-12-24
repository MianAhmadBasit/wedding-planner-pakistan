import { Suspense } from "react"

import { AppHeader, AppHeaderFallback } from "@/components/app/app-header"

export default function SignedInLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={<AppHeaderFallback />}>
        <AppHeader />
      </Suspense>
      {children}
    </div>
  )
}
