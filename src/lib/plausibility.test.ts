import { describe, it, expect } from "vitest";
import { fcfYield, fcfYieldWarnings, plausibilityWarnings, sectorWarnings } from "./plausibility";
import type { DCFInputs, DCFResult } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";

// Only tvShareOfEV is read; the other fields do not matter here.
const withShare = (tvShareOfEV: number | null) => ({ tvShareOfEV }) as DCFResult;

describe("plausibilityWarnings", () => {
  it("no warning up to 85%", () => {
    expect(plausibilityWarnings("en", withShare(71.8))).toEqual([]);
    expect(plausibilityWarnings("en", withShare(85))).toEqual([]);
  });

  it("warns above 85%", () => {
    const w = plausibilityWarnings("en", withShare(85.04));
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("85.0% of EV (above 85%)");
  });

  it("gives a different message above 100%", () => {
    // Case C2 of dcf.test.ts: PV(TV) 1238.2930 / EV 975.4669 = 126.94%
    const w = plausibilityWarnings("en", withShare(126.9436));
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("126.9% of EV (above 100%)");
    expect(w[0]).toContain("negative in total");
  });

  it("100% exactly is the 'above 85%' message", () => {
    expect(plausibilityWarnings("en", withShare(100))[0]).toContain("(above 85%)");
  });

  it("no warning when the share is not defined (EV <= 0)", () => {
    expect(plausibilityWarnings("en", withShare(null))).toEqual([]);
  });

  it("is translated and has no placeholder left", () => {
    for (const lang of ["de", "it"] as const) {
      const w = plausibilityWarnings(lang, withShare(90));
      expect(w[0]).not.toBe(plausibilityWarnings("en", withShare(90))[0]);
      expect(w[0]).not.toContain("{pct}");
    }
  });
});

describe("sectorWarnings", () => {
  it("warns for Financial Services, pointing to a DDM", () => {
    const w = sectorWarnings("en", "Financial Services");
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("banks and insurers");
    expect(w[0]).toContain("(DDM)");
  });

  it("no warning for other sectors", () => {
    for (const s of ["Technology", "Industrials", "Real Estate"]) expect(sectorWarnings("en", s)).toEqual([]);
  });

  it("is translated in de and it", () => {
    const en = sectorWarnings("en", "Financial Services")[0];
    expect(sectorWarnings("de", "Financial Services")[0]).not.toBe(en);
    expect(sectorWarnings("it", "Financial Services")[0]).toContain("banche e assicurazioni");
  });
});

// Defaults: price 155, shares 800 (M) -> market cap 155 × 800 = 124,000 M.
const inp = (over: Partial<DCFInputs> = {}): DCFInputs => ({ ...DEFAULT_INPUTS, ...over });
const fcff = (over: Partial<DCFInputs> = {}) => inp({ valuationMode: "fcff", ...over });

describe("fcfYield / fcfYieldWarnings (simple mode)", () => {
  it("defaults: 6,200 / 124,000 = 5.0%, no warning", () => {
    expect(fcfYield(inp())).toBeCloseTo(5.0, 6);
    expect(fcfYieldWarnings("en", inp())).toEqual([]);
  });

  it("FCF 100,000: 100,000 / 124,000 = 80.645% -> warning with 80.6 in all languages", () => {
    const i = inp({ baseFCF: 100000 });
    expect(fcfYield(i)).toBeCloseTo(80.6452, 4);
    for (const l of ["en", "de", "it"] as const) {
      const w = fcfYieldWarnings(l, i);
      expect(w).toHaveLength(1);
      expect(w[0]).toContain("80.6");
      expect(w[0]).not.toContain("{pct}");
    }
  });

  it("threshold: 31,000 / 124,000 = 25.0% exactly -> no warning; 31,124 / 124,000 = 25.1% -> warning", () => {
    expect(fcfYieldWarnings("en", inp({ baseFCF: 31000 }))).toEqual([]);
    expect(fcfYieldWarnings("en", inp({ baseFCF: 31124 }))[0]).toContain("25.1%");
  });

  it("AAPL as seen on the site: 105,658.4 / (345.48 × 14,532.182 = 5,020,578.24) = 2.1%, no warning", () => {
    // The old fixed threshold (FCF > 100,000 M) would have warned here.
    const i = inp({ currency: "USD", financialCurrency: "USD", currentPrice: 345.48, sharesOutstanding: 14532.182, baseFCF: 105658.4 });
    expect(fcfYield(i)).toBeCloseTo(2.1045, 4);
    expect(fcfYieldWarnings("en", i)).toEqual([]);
  });

  it("null when FCF <= 0 or market cap <= 0", () => {
    expect(fcfYield(inp({ baseFCF: 0 }))).toBeNull();
    expect(fcfYield(inp({ baseFCF: -500 }))).toBeNull();
    expect(fcfYield(inp({ baseFCF: 100000, currentPrice: 0 }))).toBeNull();
    expect(fcfYield(inp({ baseFCF: 100000, sharesOutstanding: 0 }))).toBeNull();
  });

  it("no warning when price and statements are in different currencies", () => {
    expect(fcfYieldWarnings("en", inp({ baseFCF: 100000, currency: "USD", financialCurrency: "EUR" }))).toEqual([]);
    expect(fcfYieldWarnings("en", inp({ baseFCF: 100000, currency: "USD", financialCurrency: "USD" }))).toHaveLength(1);
  });
});

describe("fcfYield (FCFF mode, FCFF of year 1)", () => {
  // Year 1 with defaults: revenue 78,000 × 1.06 = 82,680; EBIT 12% = 9,921.6;
  // tax 25% = 2,480.4 -> NOPAT 7,441.2; D&A 4% = 3,307.2; capex 4.5% = 3,720.6;
  // ΔNWC 10% × 4,680 = 468 -> FCFF = 7,441.2 + 3,307.2 − 3,720.6 − 468 = 6,559.8.
  it("defaults: 6,559.8 / 124,000 = 5.290%, no warning", () => {
    expect(fcfYield(fcff())).toBeCloseTo(5.2902, 4);
    expect(fcfYieldWarnings("en", fcff())).toEqual([]);
  });

  it("revenue 780,000 (10×): FCFF 65,598 / 124,000 = 52.9% -> warning", () => {
    const i = fcff({ baseRevenue: 780000 });
    expect(fcfYield(i)).toBeCloseTo(52.9016, 4);
    expect(fcfYieldWarnings("en", i)[0]).toContain("52.9%");
  });

  it("ignores the base FCF", () => {
    expect(fcfYield(fcff({ baseFCF: 100000 }))).toBeCloseTo(5.2902, 4);
    expect(fcfYieldWarnings("en", fcff({ baseFCF: 100000 }))).toEqual([]);
  });
});
