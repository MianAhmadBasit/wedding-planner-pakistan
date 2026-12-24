import { Suspense } from "react"

import { ActionForm, Field, SubmitButton } from "@/components/app/action-form"
import { NativeSelect, TextInput } from "@/components/app/inputs"
import { Notice, PageHeader, PageSkeleton, Section, StatusPill } from "@/components/app/display"
import { inviteMember, removeMember, revokeInvitation, updateWedding } from "@/features/weddings/actions"
import { WeddingFields } from "@/features/weddings/components/wedding-fields"
import { getCities, getMembers, getWedding } from "@/features/weddings/queries"
import { requireWeddingPage } from "@/lib/authz"
import { formatDate } from "@/lib/dates"
import { publicEnv } from "@/lib/env"
import { MEMBER_ROLE_LABELS } from "@/lib/labels"
import { createClient } from "@/lib/supabase/server"

async function Settings({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params
  const access = await requireWeddingPage(weddingId)
  const [wedding, cities, members] = await Promise.all([getWedding(weddingId), getCities(), getMembers(weddingId)])
  if (!wedding) return null
  const supabase = await createClient()
  const { data: invitations } = access.isOwner
    ? await supabase
        .from("wedding_invitations")
        .select("id, email, member_role, token, expires_at")
        .eq("wedding_id", weddingId)
        .is("accepted_at", null)
        .is("revoked_at", null)
        .order("created_at", { ascending: false })
    : { data: [] }

  return (
    <>
      <PageHeader title="Settings" description="Wedding details, budget warnings and family sharing." />
      <div className="space-y-6">
        <Section title="Wedding details">
          {access.canEdit ? (
            <ActionForm action={updateWedding} resetOnSuccess={false} className="space-y-4">
              <input type="hidden" name="weddingId" value={weddingId} />
              <WeddingFields cities={cities} defaults={wedding} showEvents={false} />
              <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
                <Field label="“Near limit” warning at (% of budget)" name="nearThresholdPct" hint="Leave empty to use the default (90%).">
                  <TextInput name="nearThresholdPct" type="number" min={50} max={100} defaultValue={wedding.near_threshold_pct ?? ""} />
                </Field>
                <Field label="Contingency reserve (%)" name="contingencyPct" hint="Used by the calculator. Leave empty for the default (10%).">
                  <TextInput name="contingencyPct" type="number" min={0} max={25} step={0.5} defaultValue={wedding.contingency_pct ?? ""} />
                </Field>
              </div>
              <SubmitButton>Save settings</SubmitButton>
            </ActionForm>
          ) : (
            <Notice>You have view-only access. Ask the owner to change these details.</Notice>
          )}
        </Section>

        <Section title="Family sharing" description="Invite family members to help plan. Editors can change everything except sharing; viewers can only look.">
          <ul className="mb-4 divide-y rounded-lg border">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  {m.fullName ?? "Family member"}
                  {m.user_id === access.user.id ? <span className="text-muted-foreground"> (you)</span> : null}
                </span>
                <span className="flex items-center gap-2">
                  <StatusPill tone={m.member_role === "owner" ? "primary" : "neutral"}>{MEMBER_ROLE_LABELS[m.member_role]}</StatusPill>
                  {access.isOwner && m.member_role !== "owner" ? (
                    <ActionForm action={removeMember} confirmMessage={`Remove ${m.fullName ?? "this member"} from the wedding?`}>
                      <input type="hidden" name="weddingId" value={weddingId} />
                      <input type="hidden" name="id" value={m.id} />
                      <SubmitButton variant="ghost" size="xs">Remove</SubmitButton>
                    </ActionForm>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>

          {access.isOwner ? (
            <>
              <ActionForm action={inviteMember} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <input type="hidden" name="weddingId" value={weddingId} />
                <Field label="Email address" name="email">
                  <TextInput name="email" type="email" autoComplete="off" placeholder="family@example.com" />
                </Field>
                <Field label="Access" name="role">
                  <NativeSelect name="role" defaultValue="editor">
                    <option value="editor">{MEMBER_ROLE_LABELS.editor}</option>
                    <option value="viewer">{MEMBER_ROLE_LABELS.viewer}</option>
                  </NativeSelect>
                </Field>
                <SubmitButton>Create invite</SubmitButton>
              </ActionForm>
              {invitations && invitations.length > 0 ? (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-medium">Open invitations</p>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Email sending is not set up yet, so share the link yourself (e.g. on WhatsApp). The person must log in with the invited email.
                  </p>
                  <ul className="divide-y rounded-lg border text-sm">
                    {invitations.map((i) => (
                      <li key={i.id} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                        <span>
                          {i.email} · {MEMBER_ROLE_LABELS[i.member_role]} · expires {formatDate(i.expires_at)}
                          <code className="mt-1 block break-all rounded bg-muted px-2 py-1 text-xs">{`${publicEnv.siteUrl}/invite/${i.token}`}</code>
                        </span>
                        <ActionForm action={revokeInvitation}>
                          <input type="hidden" name="weddingId" value={weddingId} />
                          <input type="hidden" name="id" value={i.id} />
                          <SubmitButton variant="ghost" size="xs">Revoke</SubmitButton>
                        </ActionForm>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}
        </Section>
      </div>
    </>
  )
}

export default function SettingsPage(props: PageProps<"/w/[weddingId]/settings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Settings params={props.params} />
    </Suspense>
  )
}
