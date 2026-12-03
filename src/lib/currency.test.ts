import { currencyMismatch, currencyMismatchWarning, mainCurrency, normalizeQuote } from "./currency";

describe("mainCurrency", () => {
  it("maps minor-unit codes to the main currency and leaves other codes unchanged", () => {
    expect(mainCurrency("GBp")).toBe("GBP");
    expect(mainCurrency("ZAc")).toBe("ZAR");
    expect(mainCurrency("ILA")).toBe("ILS");
    expect(mainCurrency("USD")).toBe("USD");
    expect(mainCurrency("GBP")).toBe("GBP");
    expect(mainCurrency(undefined)).toBeUndefined();
  });

  it("gives no false warning when the statements currency is also in pence", () => {
    const { currency } = normalizeQuote({ price: 3806.5, currency: "GBp" });
    expect(currencyMismatch(currency, mainCurrency("GBp"))).toBe(false);
  });
});

// Currency pairs returned by Yahoo on 2026-12-03 through a temporary copy of the
// edge function (price currency, statements currency).
describe("real Yahoo currency pairs", () => {
  const check = (priceCcy: string, finCcy: string) =>
    currencyMismatch(normalizeQuote({ price: 1, currency: priceCcy }).currency, mainCurrency(finCcy));

  it("flags SHEL.L (GBp / USD) and ASML (USD / EUR)", () => {
    expect(check("GBp", "USD")).toBe(true);
    expect(check("USD", "EUR")).toBe(true);
  });

  it("does not flag AAPL (USD / USD) or 7203.T (JPY / JPY)", () => {
    expect(check("USD", "USD")).toBe(false);
    expect(check("JPY", "JPY")).toBe(false);
  });
});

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
