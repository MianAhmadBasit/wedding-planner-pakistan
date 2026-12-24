import { Field } from "@/components/app/action-form"
import { CheckboxField, MoneyInput, NativeSelect, TextInput } from "@/components/app/inputs"
import { EVENT_TYPE_LABELS, EVENT_TYPES, TIER_LABELS } from "@/lib/labels"
import { paisaToInput, toPaisa } from "@/lib/money"

type City = { id: string; name: string }

export type WeddingDefaults = {
  title?: string
  wedding_date?: string | null
  date_is_approximate?: boolean
  city_id?: string | null
  custom_city_name?: string | null
  guest_count?: number
  total_budget?: number
  style?: string
}

export function WeddingFields({
  cities,
  defaults = {},
  showEvents = true,
  titlePlaceholder = "e.g. Ayesha & Bilal's wedding",
}: {
  cities: City[]
  defaults?: WeddingDefaults
  showEvents?: boolean
  titlePlaceholder?: string
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Wedding name" name="title" className="sm:col-span-2">
        <TextInput name="title" defaultValue={defaults.title} placeholder={titlePlaceholder} maxLength={120} />
      </Field>
      <Field label="Wedding date" name="weddingDate" hint="Leave empty if not decided.">
        <TextInput name="weddingDate" type="date" defaultValue={defaults.wedding_date ?? ""} />
      </Field>
      <div className="flex items-end pb-2">
        <CheckboxField name="dateIsApproximate" label="The date is approximate" defaultChecked={defaults.date_is_approximate} />
      </div>
      <Field label="City" name="cityId">
        <NativeSelect name="cityId" defaultValue={defaults.city_id ?? ""}>
          <option value="">Select a city</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="City name (if not listed)" name="customCityName">
        <TextInput name="customCityName" defaultValue={defaults.custom_city_name ?? ""} maxLength={80} placeholder="e.g. Bahawalpur" />
      </Field>
      <Field label="Total budget" name="totalBudget" hint="You can type 25 lakh, 1.5 crore or 2500000.">
        <MoneyInput
          name="totalBudget"
          required
          defaultValue={defaults.total_budget !== undefined ? paisaToInput(toPaisa(defaults.total_budget)) : ""}
          placeholder="25 lakh"
        />
      </Field>
      <Field label="Expected guests" name="guestCount">
        <TextInput name="guestCount" type="number" min={0} max={100000} required defaultValue={defaults.guest_count ?? ""} placeholder="300" />
      </Field>
      <Field label="Wedding style" name="style" className="sm:col-span-2">
        <NativeSelect name="style" defaultValue={defaults.style ?? "standard"}>
          {Object.entries(TIER_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {showEvents ? (
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-medium">Events you are planning</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {EVENT_TYPES.filter((t) => t !== "custom").map((t) => (
              <CheckboxField
                key={t}
                name="events"
                value={t}
                label={EVENT_TYPE_LABELS[t]}
                defaultChecked={["mehndi", "baraat", "walima"].includes(t)}
                className="rounded-lg border bg-white px-3 py-2"
              />
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">You can add custom events, dates and venues later.</p>
        </fieldset>
      ) : null}
    </div>
  )
}
