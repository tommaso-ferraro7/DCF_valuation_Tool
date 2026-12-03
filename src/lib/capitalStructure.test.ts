import { describe, it, expect } from "vitest";
import { marketEquityWeight, marketWeightWarning } from "./capitalStructure";

// Made-up numbers. Amounts in millions.
const base = {
  price: 100,
  sharesOutstanding: 10,
  totalDebt: 250,
  priceCurrency: "USD",
  financialCurrency: "USD",
};

describe("marketEquityWeight", () => {
  it("is E / (E + D) with E = price × shares", () => {
    // E = 100 × 10 = 1,000; D = 250; 1,000 / 1,250 = 0.8 -> 80%
    expect(marketEquityWeight(base)).toBe(80);
  });

  it("rounds to one decimal", () => {
    // E = 1,000; D = 30; 1,000 / 1,030 = 0.970873... -> 97.1%
    expect(marketEquityWeight({ ...base, totalDebt: 30 })).toBe(97.1);
  });

  it("is 100% with no debt", () => {
    expect(marketEquityWeight({ ...base, totalDebt: 0 })).toBe(100);
  });

  it("is null when price and debt are in different currencies", () => {
    expect(marketEquityWeight({ ...base, priceCurrency: "USD", financialCurrency: "EUR" })).toBeNull();
  });

  it("is null when a currency is unknown", () => {
    expect(marketEquityWeight({ ...base, financialCurrency: undefined })).toBeNull();
  });

  it("is null when debt, price or shares are missing or invalid", () => {
    expect(marketEquityWeight({ ...base, totalDebt: undefined })).toBeNull();
    expect(marketEquityWeight({ ...base, totalDebt: -5 })).toBeNull();
    expect(marketEquityWeight({ ...base, price: undefined })).toBeNull();
    expect(marketEquityWeight({ ...base, sharesOutstanding: 0 })).toBeNull();
  });
});

describe("marketWeightWarning", () => {
  it("names both currencies when they differ", () => {
    const w = marketWeightWarning("en", "USD", "EUR");
    expect(w).toContain("USD");
    expect(w).toContain("EUR");
    expect(w).toContain("70%");
  });

  it("is null when currencies match or one is unknown", () => {
    expect(marketWeightWarning("en", "USD", "USD")).toBeNull();
    expect(marketWeightWarning("en", "USD", undefined)).toBeNull();
  });
});
