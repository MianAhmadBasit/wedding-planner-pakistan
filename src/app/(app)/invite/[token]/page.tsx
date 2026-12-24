import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { ActionForm, SubmitButton } from "@/components/app/action-form"
import { Notice, PageSkeleton } from "@/components/app/display"
import { Button } from "@/components/ui/button"
import { acceptInvitation } from "@/features/weddings/actions"
import { requireUser } from "@/lib/authz"
import { formatDate } from "@/lib/dates"
import { MEMBER_ROLE_LABELS } from "@/lib/labels"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Wedding invitation", robots: { index: false } }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function Invitation({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const user = await requireUser(`/invite/${token}`)
  const supabase = await createClient()
  const invitation = UUID_RE.test(token)
    ? (await supabase.rpc("get_wedding_invitation", { p_token: token })).data?.[0]
    : undefined

  if (!invitation) {
    return (
      <div className="space-y-4">
        <Notice tone="warning">
          This invitation was not found for <strong>{user.email}</strong>. Make sure you are logged in with the email address
          the invitation was sent to.
        </Notice>
        <Button asChild variant="outline">
          <Link href="/dashboard">Go to my weddings</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">You&apos;re invited to “{invitation.wedding_title}”</h1>
      <p className="text-sm text-muted-foreground">
        {invitation.inviter_name ?? "A family member"} invited you with <strong>{MEMBER_ROLE_LABELS[invitation.member_role]}</strong>{" "}
        access. The invitation expires on {formatDate(invitation.expires_at)}.
      </p>
      {invitation.is_valid ? (
        <ActionForm action={acceptInvitation} resetOnSuccess={false}>
          <input type="hidden" name="token" value={token} />
          <SubmitButton>Accept invitation</SubmitButton>
        </ActionForm>
      ) : (
        <Notice tone="warning">This invitation has expired, been revoked, or was already used.</Notice>
      )}
    </div>
  )
}

export default function InvitePage(props: PageProps<"/invite/[token]">) {
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-12">
      <div className="rounded-2xl border bg-card p-6">
        <Suspense fallback={<PageSkeleton />}>
          <Invitation params={props.params} />
        </Suspense>
      </div>
    </main>
  )
}
