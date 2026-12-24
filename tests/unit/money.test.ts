import { describe, expect, it } from "vitest"

import {
  applyBasisPoints,
  floorToUnit,
  formatPKR,
  formatPkrWords,
  paisaToInput,
  parsePkrToPaisa,
  percentOf,
  roundToUnit,
  toDbAmount,
  toPaisa,
} from "@/lib/money"

describe("parsePkrToPaisa", () => {
  it.each([
    ["250000", 25_000_000n],
    ["250,000", 25_000_000n],
    ["2,50,000", 25_000_000n],
    ["PKR 1,500,000", 150_000_000n],
    ["Rs. 1500", 150_000n],
    ["1500.5", 150_050n],
    ["1500.05", 150_005n],
    ["15 lakh", 150_000_000n],
    ["1.5 crore", 1_500_000_000n],
    ["50k", 5_000_000n],
    ["2.25 lac", 22_500_000n],
    ["0", 0n],
  ])("parses %s", (input, expected) => {
    expect(parsePkrToPaisa(input)).toBe(expected)
  })

  it.each(["", "abc", "-500", "12.345", "1e6", "15 bananas", "1,5,0.0.0", "99999999999999999999"])(
    "rejects %s",
    (input) => {
      expect(parsePkrToPaisa(input)).toBeNull()
    },
  )

  it("is exact where floating point would drift", () => {
    // 0.1 + 0.2 style inputs stay exact
    expect(parsePkrToPaisa("0.10")! + parsePkrToPaisa("0.20")!).toBe(30n)
    expect(parsePkrToPaisa("1.15 lakh")).toBe(11_500_000n)
  })
})

describe("formatting", () => {
  it("formats PKR with grouping and hides zero paisa", () => {
    expect(formatPKR(25_000_000n)).toBe("PKR 250,000")
    expect(formatPKR(150_050n)).toBe("PKR 1,500.50")
    expect(formatPKR(-25_000_000n)).toBe("−PKR 250,000")
    expect(formatPKR(null)).toBe("—")
    expect(formatPKR(500, { showPaisa: true })).toBe("PKR 5.00")
  })

  it("gives lakh/crore hints", () => {
    expect(formatPkrWords(150_000_000n)).toBe("15 lakh")
    expect(formatPkrWords(125_000_000_0n)).toBe("1.25 crore")
    expect(formatPkrWords(5_000_000n)).toBe("50 thousand")
  })

  it("round-trips input strings", () => {
    expect(paisaToInput(150_000_000n)).toBe("1,500,000")
    expect(parsePkrToPaisa(paisaToInput(123_456_78n))).toBe(123_456_78n)
  })
})

describe("arithmetic helpers", () => {
  it("rounds half-up to unit", () => {
    expect(roundToUnit(149_999n, 100_000n)).toBe(100_000n)
    expect(roundToUnit(150_000n, 100_000n)).toBe(200_000n)
    expect(roundToUnit(12_345n, 1n)).toBe(12_345n)
  })
  it("floors to unit", () => {
    expect(floorToUnit(199_999n, 100_000n)).toBe(100_000n)
  })
  it("applies basis points with half-up rounding", () => {
    expect(applyBasisPoints(1_000_000n, 1000)).toBe(100_000n) // 10%
    expect(applyBasisPoints(333n, 5000)).toBe(167n) // 166.5 -> 167
    expect(applyBasisPoints(1_000n, 750)).toBe(75n) // 7.5%
  })
  it("percentOf handles zero budget", () => {
    expect(percentOf(50n, 100n)).toBe(50)
    expect(percentOf(0n, 0n)).toBe(0)
    expect(percentOf(1n, 0n)).toBe(100)
  })
  it("converts DB values safely", () => {
    expect(toPaisa(12345)).toBe(12345n)
    expect(toPaisa("12345")).toBe(12345n)
    expect(() => toPaisa(1.5)).toThrow()
    expect(toDbAmount(12345n)).toBe(12345)
    expect(() => toDbAmount(-1n)).toThrow()
  })
})
