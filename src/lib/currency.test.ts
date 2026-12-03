import { currencyMismatch, currencyMismatchWarning, normalizeQuote } from "./currency";

describe("normalizeQuote", () => {
  it("converts minor units to the main currency (price / 100)", () => {
    // 1,234 pence = 1,234 / 100 = 12.34 GBP
    expect(normalizeQuote({ price: 1234, currency: "GBp" })).toEqual({ price: 12.34, currency: "GBP" });
    // 5,000 cents = 5,000 / 100 = 50 ZAR
    expect(normalizeQuote({ price: 5000, currency: "ZAc" })).toEqual({ price: 50, currency: "ZAR" });
    // 250 agorot = 250 / 100 = 2.5 ILS
    expect(normalizeQuote({ price: 250, currency: "ILA" })).toEqual({ price: 2.5, currency: "ILS" });
  });

  it("leaves main-unit quotes unchanged (case matters: GBP is pounds, GBp is pence)", () => {
    expect(normalizeQuote({ price: 12.34, currency: "GBP" })).toEqual({ price: 12.34, currency: "GBP" });
    expect(normalizeQuote({ price: 190.5, currency: "USD" })).toEqual({ price: 190.5, currency: "USD" });
  });

  it("handles missing values", () => {
    expect(normalizeQuote({ price: undefined, currency: "GBp" })).toEqual({ price: undefined, currency: "GBP" });
    expect(normalizeQuote({ price: 100, currency: undefined })).toEqual({ price: 100, currency: undefined });
  });
});

describe("currencyMismatch", () => {
  it("is true only when both currencies are known and different", () => {
    expect(currencyMismatch("USD", "EUR")).toBe(true);
    expect(currencyMismatch("USD", "USD")).toBe(false);
    expect(currencyMismatch("USD", undefined)).toBe(false);
    expect(currencyMismatch("USD", "")).toBe(false);
    expect(currencyMismatch(undefined, "EUR")).toBe(false);
  });

  it("does not flag a pence quote once it is normalized to GBP", () => {
    const { currency } = normalizeQuote({ price: 1234, currency: "GBp" });
    expect(currencyMismatch(currency, "GBP")).toBe(false);
  });
});

describe("currencyMismatchWarning", () => {
  it("fills in both currencies in all three languages", () => {
    expect(currencyMismatchWarning("en", "USD", "EUR")).toBe(
      "Financial statements are in EUR, the share price is in USD: convert FCF and net debt to USD before relying on the result.",
    );
    for (const lang of ["de", "it"] as const) {
      const w = currencyMismatchWarning(lang, "USD", "EUR");
      expect(w).toContain("EUR");
      expect(w).toContain("USD");
      expect(w).not.toMatch(/\{(fin|price)\}/);
    }
  });

  it("returns null when there is no mismatch or the statement currency is unknown", () => {
    expect(currencyMismatchWarning("en", "USD", "USD")).toBeNull();
    expect(currencyMismatchWarning("en", "USD", undefined)).toBeNull();
  });
});
