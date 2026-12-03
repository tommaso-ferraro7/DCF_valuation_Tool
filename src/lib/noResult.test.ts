import { describe, it, expect } from "vitest";
import { noResultMessage } from "./noResult";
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
});
