import { describe, it, expect } from "vitest";
import { applyLiveData, MISSING_PLACEHOLDERS, type LiveData } from "./liveData";
import { calculateDCF } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";

// Made-up numbers, not real company data. Amounts in millions.
// The "previous company" is DEFAULT_INPUTS (illustrative Siemens figures:
// price 155 EUR, shares 800, FCF 6,200, net debt 8,500, beta 1.1).
const full: LiveData = {
  company_name: "Example Corp",
  current_price: 50,
  currency: "USD",
  financial_currency: "USD",
  shares_outstanding: 100,
  free_cash_flow: 300,
  industry: "Software—Application",
  total_debt: 1000,
  net_debt: 600,
  beta: 1.2,
};

describe("applyLiveData", () => {
  it("takes every field from a complete response and lists nothing as missing", () => {
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, full);
    expect(missing).toEqual([]);
    expect(inputs).toMatchObject({
      companyName: "Example Corp",
      currentPrice: 50,
      currency: "USD",
      financialCurrency: "USD",
      sharesOutstanding: 100,
      baseFCF: 300,
      industry: "Technology",
      netDebt: 600,
      beta: 1.2,
    });
    // E = 50 × 100 = 5,000; D = 1,000; 5,000 / 6,000 = 0.8333... -> 83.3%
    expect(inputs.equityWeight).toBe(83.3);
  });

  it("never keeps the previous company's values when beta and FCF are missing (ANT case)", () => {
    const { beta: _b, free_cash_flow: _f, ...rest } = full;
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, rest);
    expect(missing).toEqual(["baseFCF", "beta"]);
    expect(inputs.baseFCF).toBe(MISSING_PLACEHOLDERS.baseFCF); // 0, not 6,200
    expect(inputs.beta).toBe(MISSING_PLACEHOLDERS.beta); // 1, not 1.1
    expect(inputs.baseFCF).toBe(0);
    expect(inputs.beta).toBe(1);
  });

  it("sets missing price and shares to 0, so no valuation is computed", () => {
    const { current_price: _p, shares_outstanding: _s, ...rest } = full;
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, rest);
    expect(missing).toEqual(["currentPrice", "sharesOutstanding"]);
    expect(inputs.currentPrice).toBe(0);
    expect(inputs.sharesOutstanding).toBe(0);
    expect(calculateDCF(inputs)).toBeNull();
    // Without price and shares the market weight cannot be computed: 70% default.
    expect(inputs.equityWeight).toBe(DEFAULT_INPUTS.equityWeight);
  });

  it("sets missing net debt to 0 and lists it", () => {
    const { net_debt: _n, ...rest } = full;
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, rest);
    expect(missing).toEqual(["netDebt"]);
    expect(inputs.netDebt).toBe(0); // not 8,500
  });

  it("lists missing gross debt and leaves the equity weight at the 70% default", () => {
    const { total_debt: _d, ...rest } = full;
    const { inputs, missing } = applyLiveData({ ...DEFAULT_INPUTS, equityWeight: 55 }, rest);
    expect(missing).toEqual(["totalDebt"]);
    expect(inputs.equityWeight).toBe(70);
  });

  it("uses the statements currency when the price currency is missing", () => {
    const { currency: _c, ...rest } = full;
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, { ...rest, financial_currency: "CHF" });
    expect(inputs.currency).toBe("CHF");
    expect(missing).not.toContain("currency");
  });

  it("keeps the previous currency and lists it when both currencies are missing", () => {
    const { currency: _c, financial_currency: _fc, ...rest } = full;
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, rest);
    expect(inputs.currency).toBe("EUR");
    expect(inputs.financialCurrency).toBeUndefined();
    expect(missing).toContain("currency");
  });

  it("converts a price in pence and still applies the placeholders", () => {
    // 2,500 GBp = 25.00 GBP
    const data: LiveData = { ...full, current_price: 2500, currency: "GBp", financial_currency: "GBP", beta: undefined };
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, data);
    expect(inputs.currentPrice).toBe(25);
    expect(inputs.currency).toBe("GBP");
    expect(missing).toEqual(["beta"]);
    // E = 25 × 100 = 2,500; D = 1,000; 2,500 / 3,500 = 0.714285... -> 71.4%
    expect(inputs.equityWeight).toBe(71.4);
  });

  it("treats non-numeric values as missing", () => {
    const data = { ...full, beta: null, free_cash_flow: Number.NaN } as unknown as LiveData;
    const { missing } = applyLiveData(DEFAULT_INPUTS, data);
    expect(missing).toEqual(["baseFCF", "beta"]);
  });
});
