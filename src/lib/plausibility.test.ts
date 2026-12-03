import { describe, it, expect } from "vitest";
import { plausibilityWarnings, sectorWarnings } from "./plausibility";
import type { DCFResult } from "./dcf";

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
