import { describe, it, expect } from "vitest";
import { clipboardText, inputRows, operatingRows, summaryRows } from "./pdfExport";
import { calculateDCF, type DCFInputs } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";

// Case C1 of dcf.test.ts (made-up numbers): EV 2146.1364, TV share 71.83%, multiple 6.1664.
const c1: DCFInputs = {
  ...DEFAULT_INPUTS,
  valuationMode: "fcff",
  currency: "USD",
  wacc: 10,
  terminalGrowthRate: 2,
  taxRate: 25,
  netDebt: 0,
  sharesOutstanding: 10,
  currentPrice: 100,
  useWaccDecomposition: false,
  useMidYear: false,
  baseRevenue: 1000,
  revenueGrowthStart: 10,
  revenueGrowthEnd: 10,
  ebitMarginStart: 20,
  ebitMarginEnd: 20,
  daPctRevenue: 5,
  capexPctRevenue: 7,
  nwcPctRevenue: 10,
};
const must = (i: DCFInputs) => {
  const r = calculateDCF(i);
  if (!r) throw new Error("no result");
  return r;
};
const millions = (n: number) => `USD ${Math.round(n)}M`;

describe("export content", () => {
  it("simple mode: same input rows as before, plus the model", () => {
    const r = must(DEFAULT_INPUTS);
    const labels = inputRows(DEFAULT_INPUTS, r, "EUR M").map((row) => row[0]);
    expect(labels).toEqual(["Model", "Base FCF (EUR M)", "FCF Growth (%)", "WACC (%)", "Terminal Growth (%)",
      "Net Debt (EUR M)", "Shares Outstanding (M)", "Convention"]);
    expect(inputRows(DEFAULT_INPUTS, r, "EUR M")[0][1]).toBe("Simple FCF");
    expect(operatingRows(r)).toEqual([]);
    expect(summaryRows(r, millions).map((row) => row[0])).not.toContain("Implied TV / EBITDA Y5");
  });

  it("FCFF mode: operating inputs instead of base FCF and growth", () => {
    const rows = inputRows(c1, must(c1), "USD M");
    expect(rows[0]).toEqual(["Model", "Operating (FCFF)"]);
    const labels = rows.map((row) => row[0]);
    expect(labels).toContain("Base-Year Revenue (USD M)");
    expect(labels).not.toContain("Base FCF (USD M)");
    expect(rows.find((row) => row[0] === "Revenue Growth Y1 -> Y5 (%)")![1]).toBe("10.0% -> 10.0%");
  });

  it("FCFF mode: operating build-up with years as columns", () => {
    // Y1: revenue 1100, EBIT 220, taxes 55, NOPAT 165, D&A 55, capex 77, ΔNWC 10, FCFF 133
    const rows = operatingRows(must(c1));
    expect(rows).toHaveLength(10);
    rows.forEach((row) => expect(row).toHaveLength(6));
    expect(rows.map((row) => row[1])).toEqual(["1,100", "10.0", "220", "20.0", "-55", "165", "55", "-77", "-10", "133"]);
  });

  it("summary and clipboard: TV share and implied multiple", () => {
    const r = must(c1);
    const summary = summaryRows(r, millions);
    expect(summary).toContainEqual(["TV Share of EV", "71.8%"]);
    expect(summary).toContainEqual(["Implied TV / EBITDA Y5", "6.2x"]);
    const text = clipboardText(c1, r);
    expect(text).toContain("Model: Operating (FCFF)");
    expect(text).toContain("TV Share of EV: 71.8%");
    expect(text).toContain("Implied TV / EBITDA Y5: 6.2x");
  });

  it("simple clipboard has the model and TV share, no multiple", () => {
    const text = clipboardText(DEFAULT_INPUTS, must(DEFAULT_INPUTS));
    expect(text).toContain("Model: Simple FCF");
    expect(text).toContain("TV Share of EV:");
    expect(text).not.toContain("EBITDA");
  });
});
