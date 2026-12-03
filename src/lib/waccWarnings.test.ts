import { describe, it, expect } from "vitest";
import { waccWarnings } from "./waccWarnings";
import { DEFAULT_INPUTS } from "./constants";
import { t } from "./i18n";

// Made-up inputs based on the defaults: Rf 2.5, ERP 5.5, WACC built from components.
const has = (list: string[], prefix: string) => list.some((w) => w.startsWith(prefix));
const beginning = (key: string) => t("en", key).split("{")[0];

describe("waccWarnings", () => {
  it("gives no warning for the default inputs (beta 1.1)", () => {
    expect(waccWarnings("en", DEFAULT_INPUTS)).toEqual([]);
  });

  it("warns once for a negative beta", () => {
    // Cost of equity = 2.5 + (-0.248) * 5.5 = 2.5 - 1.364 = 1.136 < Rf, explained by the beta warning
    const w = waccWarnings("en", { ...DEFAULT_INPUTS, beta: -0.248 });
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("-0.25");
    expect(has(w, beginning("warnBetaNegative"))).toBe(true);
  });

  it("keeps the negative-beta warning when the adjusted beta is on (it checks the raw data)", () => {
    const w = waccWarnings("en", { ...DEFAULT_INPUTS, beta: -0.248, useAdjustedBeta: true });
    expect(has(w, beginning("warnBetaNegative"))).toBe(true);
  });

  it("warns when beta is outside 0.3–2.5", () => {
    expect(has(waccWarnings("en", { ...DEFAULT_INPUTS, beta: 0.2 }), beginning("warnBetaRange"))).toBe(true);
    expect(has(waccWarnings("en", { ...DEFAULT_INPUTS, beta: 3 }), beginning("warnBetaRange"))).toBe(true);
    expect(waccWarnings("en", { ...DEFAULT_INPUTS, beta: 0.3 })).toEqual([]);
    expect(waccWarnings("en", { ...DEFAULT_INPUTS, beta: 2.5 })).toEqual([]);
  });

  it("warns when the cost of equity is below Rf with a non-negative beta", () => {
    // Negative ERP: 2.5 + 1.1 * (-1) = 1.4 < 2.5
    const w = waccWarnings("en", { ...DEFAULT_INPUTS, equityRiskPremium: -1 });
    expect(w).toEqual([t("en", "warnCostOfEquityLow").replace("{re}", "1.40").replace("{rf}", "2.50")]);
  });

  it("gives no warning when the WACC is entered by hand", () => {
    expect(waccWarnings("en", { ...DEFAULT_INPUTS, beta: -1, useWaccDecomposition: false })).toEqual([]);
  });

  it("warns about the default Rf when the cash flows are not in euro", () => {
    const w = waccWarnings("en", { ...DEFAULT_INPUTS, currency: "USD", financialCurrency: "USD" });
    expect(w).toEqual([t("en", "warnRfDefault").replace("{code}", "USD")]);
  });

  it("uses the statements currency when known (ADR: price in USD, statements in EUR)", () => {
    expect(waccWarnings("en", { ...DEFAULT_INPUTS, currency: "USD", financialCurrency: "EUR" })).toEqual([]);
    const w = waccWarnings("en", { ...DEFAULT_INPUTS, currency: "EUR", financialCurrency: "GBP" });
    expect(w).toEqual([t("en", "warnRfDefault").replace("{code}", "GBP")]);
  });

  it("does not warn once Rf has been changed from 2.5", () => {
    expect(waccWarnings("en", { ...DEFAULT_INPUTS, currency: "USD", riskFreeRate: 4.2 })).toEqual([]);
  });
});
