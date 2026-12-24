import { Suspense } from "react"

import { WeddingNav } from "@/components/app/wedding-nav"

export default function WeddingLayout({ children }: LayoutProps<"/w/[weddingId]">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-0 lg:flex-row lg:py-6">
      <aside className="lg:sticky lg:top-20 lg:w-52 lg:shrink-0 lg:self-start">
        <Suspense fallback={<div className="h-12 lg:h-96" />}>
          <WeddingNav />
        </Suspense>
      </aside>
      <main className="min-w-0 flex-1 pb-12">{children}</main>
    </div>
  )
}
