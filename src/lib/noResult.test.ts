import { describe, it, expect } from "vitest";
import { blockingErrorKey, noResultMessage } from "./noResult";
import { calculateDCF } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";

describe("noResultMessage", () => {
  it("gives the TGR reason when TGR >= WACC", () => {
    const i = { ...DEFAULT_INPUTS, wacc: 3, terminalGrowthRate: 3 };
    expect(noResultMessage("en", i)).toBe("No result: Terminal Growth Rate must be less than WACC. Fix the values on the Inputs page.");
    expect(noResultMessage("it", i)).toContain("Il tasso terminale deve essere inferiore al WACC");
  });

  it("gives the shares / price reason otherwise", () => {
    const i = { ...DEFAULT_INPUTS, sharesOutstanding: 0 };
    expect(noResultMessage("en", i)).toContain("Shares Outstanding and Current Price must be greater than zero");
    expect(noResultMessage("de", i)).toContain("Ausstehende Aktien und aktueller Kurs");
  });

  it("leaves no placeholder", () => {
    for (const lang of ["en", "de", "it"] as const) {
      expect(noResultMessage(lang, { ...DEFAULT_INPUTS, currentPrice: 0 })).not.toContain("{reason}");
    }
  });

  it("gives the revenue reason in FCFF mode with revenue <= 0", () => {
    const i = { ...DEFAULT_INPUTS, valuationMode: "fcff" as const, baseRevenue: 0 };
    expect(noResultMessage("en", i)).toContain("Base-year revenue must be greater than zero");
    expect(noResultMessage("it", i)).toContain("I ricavi dell'anno base devono essere maggiori di zero");
  });
});

describe("blockingErrorKey", () => {
  const fcff = { ...DEFAULT_INPUTS, valuationMode: "fcff" as const };
  it.each([
    ["valid simple inputs", DEFAULT_INPUTS, null],
    ["valid FCFF inputs", fcff, null],
    ["TGR >= WACC comes first", { ...fcff, wacc: 2, terminalGrowthRate: 2, baseRevenue: 0 }, "errTGR"],
    ["shares before revenue", { ...fcff, sharesOutstanding: 0, baseRevenue: 0 }, "errInvalidInputs"],
    ["revenue <= 0 in FCFF mode", { ...fcff, baseRevenue: -1 }, "errRevenue"],
    ["revenue <= 0 ignored in simple mode", { ...DEFAULT_INPUTS, baseRevenue: 0 }, null],
  ] as const)("%s", (_label, i, key) => {
    expect(blockingErrorKey(i)).toBe(key);
    // Same rule as calculateDCF: an error key exactly when there is no result.
    expect(calculateDCF(i) === null).toBe(key !== null);
  });
});
