import { describe, it, expect } from "vitest"
import {
  parseDateIST,
  parsePrice,
  parseArrivals,
  cleanPriceFields,
  splitCsvLine,
  dedupePriceRows,
  chunk,
} from "../lib/ingest/clean"

describe("parseDateIST", () => {
  it("converts dd/mm/yyyy to YYYY-MM-DD", () => {
    expect(parseDateIST("05/03/2026")).toBe("2026-03-05")
  })

  it("trims surrounding whitespace before parsing", () => {
    expect(parseDateIST("  27/11/2026 ")).toBe("2026-11-27")
  })

  it("accepts leap day in a leap year and rejects it otherwise", () => {
    expect(parseDateIST("29/02/2024")).toBe("2024-02-29")
    expect(parseDateIST("29/02/2025")).toBeNull()
  })

  it("rejects dates that do not exist", () => {
    expect(parseDateIST("31/02/2026")).toBeNull()
    expect(parseDateIST("31/04/2026")).toBeNull()
  })

  it("rejects day 00 and month 13", () => {
    expect(parseDateIST("00/01/2026")).toBeNull()
    expect(parseDateIST("01/13/2026")).toBeNull()
  })

  it("requires exactly two-digit day, month and four-digit year", () => {
    expect(parseDateIST("1/3/2026")).toBeNull()
    expect(parseDateIST("05/03/26")).toBeNull()
    expect(parseDateIST("05/03/2026abc")).toBeNull()
  })

  it("rejects other separators and ISO format", () => {
    expect(parseDateIST("05-03-2026")).toBeNull()
    expect(parseDateIST("2026-03-05")).toBeNull()
  })

  it("returns null for empty or whitespace-only input", () => {
    expect(parseDateIST("")).toBeNull()
    expect(parseDateIST("   ")).toBeNull()
  })
})

describe("parsePrice", () => {
  it("parses numeric strings and numbers", () => {
    expect(parsePrice("2000")).toBe(2000)
    expect(parsePrice(2000)).toBe(2000)
    expect(parsePrice("1234.5")).toBe(1234.5)
  })

  it("trims whitespace around numeric strings", () => {
    expect(parsePrice(" 2300 ")).toBe(2300)
  })

  it("accepts exponent notation because Number() does", () => {
    expect(parsePrice("1e3")).toBe(1000)
  })

  it("returns null for null, undefined, and empty or blank strings", () => {
    expect(parsePrice(null)).toBeNull()
    expect(parsePrice(undefined)).toBeNull()
    expect(parsePrice("")).toBeNull()
    expect(parsePrice("   ")).toBeNull()
  })

  it("returns null for zero and negative prices", () => {
    expect(parsePrice(0)).toBeNull()
    expect(parsePrice("0")).toBeNull()
    expect(parsePrice(-5)).toBeNull()
    expect(parsePrice("-5")).toBeNull()
  })

  it("returns null for non-numeric, non-finite and NaN input", () => {
    expect(parsePrice("abc")).toBeNull()
    expect(parsePrice("NaN")).toBeNull()
    expect(parsePrice("Infinity")).toBeNull()
    expect(parsePrice(Number.NaN)).toBeNull()
    expect(parsePrice(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it("does not strip thousands separators, so comma-formatted values are rejected", () => {
    expect(parsePrice("2,000")).toBeNull()
  })
})

describe("parseArrivals", () => {
  it("parses positive numbers and decimal strings", () => {
    expect(parseArrivals("12.5")).toBe(12.5)
    expect(parseArrivals(40)).toBe(40)
  })

  it("accepts zero arrivals (unlike parsePrice)", () => {
    expect(parseArrivals(0)).toBe(0)
    expect(parseArrivals("0")).toBe(0)
  })

  it("returns null for negative values", () => {
    expect(parseArrivals(-1)).toBeNull()
    expect(parseArrivals("-1")).toBeNull()
  })

  it("returns null for null, undefined, blank, non-numeric and non-finite input", () => {
    expect(parseArrivals(null)).toBeNull()
    expect(parseArrivals(undefined)).toBeNull()
    expect(parseArrivals("")).toBeNull()
    expect(parseArrivals("  ")).toBeNull()
    expect(parseArrivals("x")).toBeNull()
    expect(parseArrivals(Number.POSITIVE_INFINITY)).toBeNull()
  })
})

describe("cleanPriceFields", () => {
  const valid = {
    arrival_date: "27/11/2026",
    min_price: "1800",
    max_price: "2200",
    modal_price: "2000",
  }

  it("returns ok with ISO date and numeric prices for a valid row", () => {
    expect(cleanPriceFields(valid)).toEqual({
      ok: true,
      priceDate: "2026-11-27",
      minPriceRsPerQtl: 1800,
      maxPriceRsPerQtl: 2200,
      modalPriceRsPerQtl: 2000,
    })
  })

  it("accepts numeric prices and min === modal === max", () => {
    expect(
      cleanPriceFields({ arrival_date: "01/12/2026", min_price: 2000, max_price: 2000, modal_price: 2000 })
    ).toEqual({
      ok: true,
      priceDate: "2026-12-01",
      minPriceRsPerQtl: 2000,
      maxPriceRsPerQtl: 2000,
      modalPriceRsPerQtl: 2000,
    })
  })

  it("returns invalid_date for a malformed or non-existent date", () => {
    expect(cleanPriceFields({ ...valid, arrival_date: "31/02/2026" })).toEqual({
      ok: false,
      reason: "invalid_date",
    })
    expect(cleanPriceFields({ ...valid, arrival_date: "" })).toEqual({
      ok: false,
      reason: "invalid_date",
    })
  })

  it("checks the date before prices, so a bad date wins over bad prices", () => {
    expect(
      cleanPriceFields({ arrival_date: "bad", min_price: "", max_price: "", modal_price: "" })
    ).toEqual({ ok: false, reason: "invalid_date" })
  })

  it("returns invalid_price when any price is blank, zero, negative or non-numeric", () => {
    expect(cleanPriceFields({ ...valid, min_price: "" })).toEqual({ ok: false, reason: "invalid_price" })
    expect(cleanPriceFields({ ...valid, max_price: 0 })).toEqual({ ok: false, reason: "invalid_price" })
    expect(cleanPriceFields({ ...valid, modal_price: "-2000" })).toEqual({
      ok: false,
      reason: "invalid_price",
    })
    expect(cleanPriceFields({ ...valid, modal_price: "n/a" })).toEqual({
      ok: false,
      reason: "invalid_price",
    })
  })

  it("returns modal_out_of_range when modal is below min or above max", () => {
    expect(cleanPriceFields({ ...valid, modal_price: "1700" })).toEqual({
      ok: false,
      reason: "modal_out_of_range",
    })
    expect(cleanPriceFields({ ...valid, modal_price: "2300" })).toEqual({
      ok: false,
      reason: "modal_out_of_range",
    })
  })

  it("does not check min <= max on its own; only modal is bounded", () => {
    // min above max with modal inside neither bound is caught as modal_out_of_range
    expect(
      cleanPriceFields({ arrival_date: "27/11/2026", min_price: 2200, max_price: 1800, modal_price: 2000 })
    ).toEqual({ ok: false, reason: "modal_out_of_range" })
  })
})

describe("splitCsvLine", () => {
  it("splits a plain line on commas", () => {
    expect(splitCsvLine("a,b,c")).toEqual(["a", "b", "c"])
  })

  it("returns one empty field for an empty line", () => {
    expect(splitCsvLine("")).toEqual([""])
  })

  it("keeps empty fields between and after commas", () => {
    expect(splitCsvLine("a,,c")).toEqual(["a", "", "c"])
    expect(splitCsvLine("a,")).toEqual(["a", ""])
  })

  it("keeps commas inside double quotes as part of one field", () => {
    expect(splitCsvLine('"Kolar, APMC",2000')).toEqual(["Kolar, APMC", "2000"])
  })

  it("turns doubled quotes inside a quoted field into a literal quote", () => {
    expect(splitCsvLine('"say ""hi""",x')).toEqual(['say "hi"', "x"])
  })

  it("returns an empty quoted field as an empty string", () => {
    expect(splitCsvLine('"",b')).toEqual(["", "b"])
  })

  it("does not trim fields", () => {
    expect(splitCsvLine(" a , b ")).toEqual([" a ", " b "])
  })

  it("does not throw on an unterminated quote; the rest of the line becomes one field", () => {
    expect(splitCsvLine('"abc,def')).toEqual(["abc,def"])
  })
})

describe("dedupePriceRows", () => {
  type Row = { mandi_id: string; crop_id: string; price_date: string; arrivals?: number | null; tag: string }
  const row = (
    mandi_id: string,
    price_date: string,
    arrivals: number | null | undefined,
    tag: string,
    crop_id = "ragi"
  ): Row => ({ mandi_id, crop_id, price_date, arrivals, tag })

  it("returns an empty array for empty input", () => {
    expect(dedupePriceRows([])).toEqual([])
  })

  it("keeps the row with the highest arrivals for a duplicate key", () => {
    const out = dedupePriceRows([
      row("m1", "2026-11-27", 10, "low"),
      row("m1", "2026-11-27", 25, "high"),
      row("m1", "2026-11-27", 15, "mid"),
    ])
    expect(out.map((r) => r.tag)).toEqual(["high"])
  })

  it("keeps the first seen row when arrivals are tied", () => {
    const out = dedupePriceRows([row("m1", "2026-11-27", 10, "first"), row("m1", "2026-11-27", 10, "second")])
    expect(out.map((r) => r.tag)).toEqual(["first"])
  })

  it("replaces a row with null arrivals when a later row has arrivals", () => {
    const out = dedupePriceRows([row("m1", "2026-11-27", null, "none"), row("m1", "2026-11-27", 0, "zero")])
    expect(out.map((r) => r.tag)).toEqual(["zero"])
  })

  it("keeps the first row when a later duplicate has missing arrivals", () => {
    const out = dedupePriceRows([row("m1", "2026-11-27", 5, "kept"), row("m1", "2026-11-27", undefined, "dropped")])
    expect(out.map((r) => r.tag)).toEqual(["kept"])
  })

  it("keeps the first of two rows that both lack arrivals", () => {
    const out = dedupePriceRows([row("m1", "2026-11-27", null, "a"), row("m1", "2026-11-27", undefined, "b")])
    expect(out.map((r) => r.tag)).toEqual(["a"])
  })

  it("treats different mandi, crop or date as different keys", () => {
    const out = dedupePriceRows([
      row("m1", "2026-11-27", 1, "a"),
      row("m2", "2026-11-27", 1, "b"),
      row("m1", "2026-11-28", 1, "c"),
      row("m1", "2026-11-27", 1, "d", "maize"),
    ])
    expect(out.map((r) => r.tag)).toEqual(["a", "b", "c", "d"])
  })

  it("preserves the order of first appearance of each key", () => {
    const out = dedupePriceRows([
      row("m1", "2026-11-27", 10, "A-low"),
      row("m2", "2026-11-27", 1, "B"),
      row("m1", "2026-11-27", 20, "A-high"),
    ])
    expect(out.map((r) => r.tag)).toEqual(["A-high", "B"])
  })
})

describe("chunk", () => {
  it("splits into chunks of at most the given size, last one may be shorter", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  })

  it("returns one chunk when size exceeds length", () => {
    expect(chunk([1, 2], 10)).toEqual([[1, 2]])
  })

  it("returns an empty array for empty input", () => {
    expect(chunk([], 3)).toEqual([])
  })

  it("throws for size 0 or negative size", () => {
    expect(() => chunk([1], 0)).toThrow("chunk size must be > 0")
    expect(() => chunk([1], -1)).toThrow("chunk size must be > 0")
  })

  it("does not mutate the input array", () => {
    const input = [1, 2, 3]
    chunk(input, 2)
    expect(input).toEqual([1, 2, 3])
  })
})
