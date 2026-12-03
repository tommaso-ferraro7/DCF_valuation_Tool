import { describe, it, expect } from "vitest";
import { withDefaults } from "./inputs";
import { DEFAULT_INPUTS } from "./constants";
import { calculateDCF, type DCFInputs } from "./dcf";

// Inputs as saved before the FCFF mode existed: no valuationMode, no operating fields.
const { valuationMode: _m, baseRevenue: _r, revenueGrowthStart: _a, revenueGrowthEnd: _b, ebitMarginStart: _c,
  ebitMarginEnd: _d, daPctRevenue: _e, capexPctRevenue: _f, nwcPctRevenue: _g, ...oldSaved } = {
  ...DEFAULT_INPUTS,
  companyName: "Old Co",
  baseFCF: 1234,
};

describe("withDefaults", () => {
  it("fills the missing FCFF fields and keeps simple mode", () => {
    const i = withDefaults(oldSaved);
    expect(i.valuationMode).toBe("simple");
    expect(i.baseRevenue).toBe(DEFAULT_INPUTS.baseRevenue);
    expect(i.nwcPctRevenue).toBe(DEFAULT_INPUTS.nwcPctRevenue);
  });

  it("keeps every saved value", () => {
    const i = withDefaults(oldSaved);
    expect(i.companyName).toBe("Old Co");
    expect(i.baseFCF).toBe(1234);
    const saved: DCFInputs = { ...DEFAULT_INPUTS, valuationMode: "fcff", baseRevenue: 500 };
    expect(withDefaults(saved)).toEqual(saved);
  });

  it("old inputs switched to FCFF mode give a number, not NaN", () => {
    const r = calculateDCF({ ...withDefaults(oldSaved), valuationMode: "fcff" });
    expect(r).not.toBeNull();
    expect(Number.isFinite(r!.enterpriseValue)).toBe(true);
  });

  it("null or undefined gives the defaults", () => {
    expect(withDefaults(null)).toEqual(DEFAULT_INPUTS);
    expect(withDefaults(undefined)).toEqual(DEFAULT_INPUTS);
  });
});
