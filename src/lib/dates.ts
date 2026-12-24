import { formatInTimeZone, fromZonedTime } from "date-fns-tz"

/** Timestamps are stored in UTC and shown in the user's timezone (default Pakistan). */
export const DEFAULT_TIMEZONE = "Asia/Karachi"

export function formatDate(value: string | Date | null | undefined, tz = DEFAULT_TIMEZONE): string {
  if (!value) return "—"
  // Plain dates ("2027-03-14") have no time component; format them as-is.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number)
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    })
  }
  return formatInTimeZone(value, tz, "d MMM yyyy")
}

export function formatDateTime(value: string | Date | null | undefined, tz = DEFAULT_TIMEZONE): string {
  if (!value) return "—"
  return formatInTimeZone(value, tz, "d MMM yyyy, h:mm a")
}

export function formatMonthYear(value: string | null | undefined): string {
  if (!value) return "—"
  const [y, m] = value.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
}

/** "2027-03-14T18:00" (wall clock in tz) -> ISO UTC string, or null. */
export function localInputToUtcIso(value: string | null | undefined, tz = DEFAULT_TIMEZONE): string | null {
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  return fromZonedTime(value, tz).toISOString()
}

/** ISO UTC -> "2027-03-14T18:00" in tz, for <input type="datetime-local">. */
export function utcIsoToLocalInput(value: string | null | undefined, tz = DEFAULT_TIMEZONE): string {
  if (!value) return ""
  return formatInTimeZone(value, tz, "yyyy-MM-dd'T'HH:mm")
}

/** Today's date (YYYY-MM-DD) in tz. */
export function todayInTz(tz = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(new Date(), tz, "yyyy-MM-dd")
}

/** Whole days from today (tz) until a YYYY-MM-DD date; negative if past. */
export function daysUntil(date: string, tz = DEFAULT_TIMEZONE): number {
  const [y, m, d] = date.split("-").map(Number)
  const [ty, tm, td] = todayInTz(tz).split("-").map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000)
}
