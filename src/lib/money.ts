/**
 * Money helpers. All amounts are integer paisa held as `bigint` (1 PKR = 100 paisa).
 * Never use floating point for money. Database values arrive as JSON numbers
 * (bigint columns limited to Number.MAX_SAFE_INTEGER by the money_paisa domain)
 * and are converted to bigint immediately.
 */

export type Paisa = bigint

export const PAISA_PER_RUPEE = 100n
export const MAX_PAISA = BigInt(Number.MAX_SAFE_INTEGER)

/** Convert a DB/JSON value to paisa. Throws on non-integers. */
export function toPaisa(value: number | string | bigint | null | undefined): Paisa {
  if (value === null || value === undefined) return 0n
  if (typeof value === "bigint") return value
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`Invalid money value: ${value}`)
    return BigInt(value)
  }
  if (!/^-?\d+$/.test(value)) throw new Error(`Invalid money value: ${value}`)
  return BigInt(value)
}

export function toPaisaOrNull(value: number | string | bigint | null | undefined): Paisa | null {
  return value === null || value === undefined ? null : toPaisa(value)
}

/** Convert paisa to a JSON-safe number for sending to the database. */
export function toDbAmount(paisa: Paisa): number {
  if (paisa < 0n || paisa > MAX_PAISA) throw new Error("Amount out of range")
  return Number(paisa)
}

export function rupees(pkr: number | bigint): Paisa {
  return BigInt(pkr) * PAISA_PER_RUPEE
}

const MULTIPLIERS: Record<string, bigint> = {
  "": 1n,
  k: 1_000n,
  thousand: 1_000n,
  lakh: 100_000n,
  lakhs: 100_000n,
  lac: 100_000n,
  lacs: 100_000n,
  l: 100_000n,
  crore: 10_000_000n,
  crores: 10_000_000n,
  cr: 10_000_000n,
}

/**
 * Parse a user-entered PKR amount into paisa, exactly.
 * Accepts: "250000", "2,50,000", "1,500,000.50", "PKR 15,000", "15 lakh", "1.5 crore", "50k".
 * Returns null for invalid, negative, or sub-paisa values.
 */
export function parsePkrToPaisa(input: string): Paisa | null {
  if (typeof input !== "string") return null
  const normalised = input
    .trim()
    .toLowerCase()
    .replace(/^(pkr|rs\.?|rupees?)\s*/, "")
    .replace(/[,\s](?=\d)/g, "")
    .replace(/\s+/g, " ")
    .trim()
  if (normalised === "") return null
  const match = /^(\d+)(?:\.(\d+))?\s?([a-z]*)$/.exec(normalised)
  if (!match) return null
  const [, whole, fraction = "", suffix] = match
  const multiplier = MULTIPLIERS[suffix]
  if (multiplier === undefined) return null

  const scale = 10n ** BigInt(fraction.length)
  const numerator = (BigInt(whole) * scale + BigInt(fraction || "0")) * multiplier * PAISA_PER_RUPEE
  if (numerator % scale !== 0n) return null // finer than one paisa
  const paisa = numerator / scale
  if (paisa > MAX_PAISA) return null
  return paisa
}

const groupFormatter = new Intl.NumberFormat("en-US")

/** "PKR 1,500,000" (paisa shown only when non-zero, or when `showPaisa`). */
export function formatPKR(paisa: Paisa | number | null | undefined, opts: { showPaisa?: boolean; signed?: boolean } = {}): string {
  if (paisa === null || paisa === undefined) return "—"
  const value = typeof paisa === "bigint" ? paisa : toPaisa(paisa)
  const negative = value < 0n
  const abs = negative ? -value : value
  const whole = abs / PAISA_PER_RUPEE
  const frac = abs % PAISA_PER_RUPEE
  let body = groupFormatter.format(whole)
  if (opts.showPaisa || frac !== 0n) body += "." + frac.toString().padStart(2, "0")
  const sign = negative ? "−" : opts.signed && value > 0n ? "+" : ""
  return `${sign}PKR ${body}`
}

/** Short spoken-style hint used under inputs: "15 lakh", "1.25 crore", "50 thousand". */
export function formatPkrWords(paisa: Paisa): string {
  const pkr = paisa / PAISA_PER_RUPEE
  const fmt = (n: bigint, unit: bigint, label: string) => {
    const whole = n / unit
    const rem = ((n % unit) * 100n) / unit
    const dec = rem === 0n ? "" : "." + rem.toString().padStart(2, "0").replace(/0$/, "")
    return `${groupFormatter.format(whole)}${dec} ${label}`
  }
  if (pkr >= 10_000_000n) return fmt(pkr, 10_000_000n, "crore")
  if (pkr >= 100_000n) return fmt(pkr, 100_000n, "lakh")
  if (pkr >= 1_000n) return fmt(pkr, 1_000n, "thousand")
  return `${pkr} rupees`
}

/** Paisa -> plain input string, e.g. 150000000n -> "1,500,000". */
export function paisaToInput(paisa: Paisa | null | undefined): string {
  if (paisa === null || paisa === undefined) return ""
  const whole = paisa / PAISA_PER_RUPEE
  const frac = paisa % PAISA_PER_RUPEE
  return groupFormatter.format(whole) + (frac === 0n ? "" : "." + frac.toString().padStart(2, "0"))
}

export function sumPaisa(values: Iterable<Paisa>): Paisa {
  let total = 0n
  for (const v of values) total += v
  return total
}

export function maxPaisa(a: Paisa, b: Paisa): Paisa {
  return a > b ? a : b
}

export function minPaisa(a: Paisa, b: Paisa): Paisa {
  return a < b ? a : b
}

/** Round half-up to the nearest multiple of `unit` (unit > 0). */
export function roundToUnit(value: Paisa, unit: Paisa): Paisa {
  if (unit <= 1n) return value
  const r = value % unit
  return r * 2n >= unit ? value - r + unit : value - r
}

/** Round down to a multiple of `unit`. */
export function floorToUnit(value: Paisa, unit: Paisa): Paisa {
  if (unit <= 1n) return value
  return value - (value % unit)
}

/** value * basisPoints / 10000, rounded half-up. */
export function applyBasisPoints(value: Paisa, basisPoints: number): Paisa {
  const bp = BigInt(Math.round(basisPoints))
  return (value * bp * 2n + 10_000n) / 20_000n
}

/** Percent (0-100, up to 2 decimals) -> integer basis points. */
export function percentToBasisPoints(pct: number): number {
  return Math.round(pct * 100)
}

/** Integer percentage of part/whole (floor), safe for bigint. */
export function percentOf(part: Paisa, whole: Paisa): number {
  if (whole <= 0n) return part > 0n ? 100 : 0
  return Number((part * 100n) / whole)
}
