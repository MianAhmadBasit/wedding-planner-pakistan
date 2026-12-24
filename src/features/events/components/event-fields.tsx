import { Field } from "@/components/app/action-form"
import { MoneyInput, NativeSelect, TextArea, TextInput } from "@/components/app/inputs"
import { utcIsoToLocalInput } from "@/lib/dates"
import { EVENT_STATUS_LABELS, EVENT_TYPE_LABELS, EVENT_TYPES } from "@/lib/labels"
import { paisaToInput, toPaisa } from "@/lib/money"

export type EventDefaults = {
  id?: string
  event_type?: string
  title?: string
  starts_at?: string | null
  ends_at?: string | null
  venue_name?: string | null
  venue_address?: string | null
  guest_count?: number | null
  event_budget?: number | null
  status?: string
  notes?: string | null
}

export function EventFields({ defaults = {}, tz, weddingGuests }: { defaults?: EventDefaults; tz: string; weddingGuests: number }) {
  const p = defaults.id ? `${defaults.id}-` : "new-"
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Event type" name="eventType" htmlFor={`${p}eventType`}>
        <NativeSelect name="eventType" id={`${p}eventType`} defaultValue={defaults.event_type ?? "mehndi"}>
          {EVENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {EVENT_TYPE_LABELS[t]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Event name" name="title" htmlFor={`${p}title`}>
        <TextInput name="title" id={`${p}title`} defaultValue={defaults.title ?? ""} maxLength={120} placeholder="e.g. Mehndi night" />
      </Field>
      <Field label="Starts" name="startsAt" htmlFor={`${p}startsAt`} hint="Pakistan time">
        <TextInput name="startsAt" id={`${p}startsAt`} type="datetime-local" defaultValue={utcIsoToLocalInput(defaults.starts_at, tz)} />
      </Field>
      <Field label="Ends" name="endsAt" htmlFor={`${p}endsAt`}>
        <TextInput name="endsAt" id={`${p}endsAt`} type="datetime-local" defaultValue={utcIsoToLocalInput(defaults.ends_at, tz)} />
      </Field>
      <Field label="Venue" name="venueName" htmlFor={`${p}venueName`}>
        <TextInput name="venueName" id={`${p}venueName`} defaultValue={defaults.venue_name ?? ""} maxLength={160} />
      </Field>
      <Field label="Venue address" name="venueAddress" htmlFor={`${p}venueAddress`}>
        <TextInput name="venueAddress" id={`${p}venueAddress`} defaultValue={defaults.venue_address ?? ""} maxLength={300} />
      </Field>
      <Field label="Guests" name="guestCount" htmlFor={`${p}guestCount`} hint={`Leave empty to use the wedding's ${weddingGuests.toLocaleString("en-US")} guests.`}>
        <TextInput name="guestCount" id={`${p}guestCount`} type="number" min={0} max={100000} defaultValue={defaults.guest_count ?? ""} />
      </Field>
      <Field label="Event budget (optional)" name="eventBudget" htmlFor={`${p}eventBudget`}>
        <MoneyInput
          name="eventBudget"
          id={`${p}eventBudget`}
          defaultValue={defaults.event_budget !== null && defaults.event_budget !== undefined ? paisaToInput(toPaisa(defaults.event_budget)) : ""}
        />
      </Field>
      <Field label="Status" name="status" htmlFor={`${p}status`}>
        <NativeSelect name="status" id={`${p}status`} defaultValue={defaults.status ?? "planning"}>
          {Object.entries(EVENT_STATUS_LABELS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Notes" name="notes" htmlFor={`${p}notes`} className="sm:col-span-2">
        <TextArea name="notes" id={`${p}notes`} defaultValue={defaults.notes ?? ""} maxLength={4000} />
      </Field>
    </div>
  )
}
