import { currencySymbol, formatBillions, formatCurrency, formatMillions } from "./formatters";

describe("currencySymbol", () => {
  it("maps known ISO codes to their symbol", () => {
    expect(currencySymbol("EUR")).toBe("€");
    expect(currencySymbol("USD")).toBe("$");
    expect(currencySymbol("GBP")).toBe("£");
    expect(currencySymbol("JPY")).toBe("¥");
    expect(currencySymbol("CHF")).toBe("CHF ");
  });

  it("shows unknown codes as the code plus a space", () => {
    expect(currencySymbol("SEK")).toBe("SEK ");
  });

  it("gives no symbol (never a default euro) when the code is missing", () => {
    expect(currencySymbol("")).toBe("");
  });
});

describe("formatCurrency / formatMillions / formatBillions", () => {
  it("uses the currency that is passed in", () => {
    expect(formatCurrency(1234.5, 2, "USD")).toBe("$1,234.50");
    expect(formatCurrency(155, 2, "EUR")).toBe("€155.00");
    expect(formatMillions(6200, 0, "JPY")).toBe("¥6,200M");
    expect(formatMillions(8500, 0, "CHF")).toBe("CHF 8,500M");
    // 12,340 M / 1000 = 12.34 B
    expect(formatBillions(12340, 2, "GBP")).toBe("£12.34B");
  });

  it("shows a dash for missing values", () => {
    expect(formatCurrency(null, 2, "USD")).toBe("—");
    expect(formatMillions(undefined, 0, "USD")).toBe("—");
    expect(formatBillions(Number.NaN, 2, "USD")).toBe("—");
  });
});
