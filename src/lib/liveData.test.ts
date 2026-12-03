import { describe, it, expect } from "vitest";
import { applyLiveData, fcffFetchReminder, missingNotices, roundTo, ttmReceived, withoutEdited, MISSING_PLACEHOLDERS, type LiveData, type MissingField } from "./liveData";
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
  total_revenue: 2000,
  operating_margin: 12.5,
  da_pct_revenue: 4,
};

describe("applyLiveData", () => {
  it("takes every field from a complete response and lists only the D&A estimate to check", () => {
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, full);
    expect(missing).toEqual(["daEstimated"]);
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
    expect(missing).toEqual(["baseFCF", "beta", "daEstimated"]);
    expect(inputs.baseFCF).toBe(MISSING_PLACEHOLDERS.baseFCF); // 0, not 6,200
    expect(inputs.beta).toBe(MISSING_PLACEHOLDERS.beta); // 1, not 1.1
    expect(inputs.baseFCF).toBe(0);
    expect(inputs.beta).toBe(1);
  });

  it("sets missing price and shares to 0, so no valuation is computed", () => {
    const { current_price: _p, shares_outstanding: _s, ...rest } = full;
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, rest);
    expect(missing).toEqual(["currentPrice", "sharesOutstanding", "daEstimated"]);
    expect(inputs.currentPrice).toBe(0);
    expect(inputs.sharesOutstanding).toBe(0);
    expect(calculateDCF(inputs)).toBeNull();
    // Without price and shares the market weight cannot be computed: 70% default.
    expect(inputs.equityWeight).toBe(DEFAULT_INPUTS.equityWeight);
  });

  it("sets missing net debt to 0 and lists it", () => {
    const { net_debt: _n, ...rest } = full;
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, rest);
    expect(missing).toEqual(["netDebt", "daEstimated"]);
    expect(inputs.netDebt).toBe(0); // not 8,500
  });

  it("lists missing gross debt and leaves the equity weight at the 70% default", () => {
    const { total_debt: _d, ...rest } = full;
    const { inputs, missing } = applyLiveData({ ...DEFAULT_INPUTS, equityWeight: 55 }, rest);
    expect(missing).toEqual(["daEstimated", "totalDebt"]);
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
    expect(missing).toEqual(["beta", "daEstimated"]);
    // E = 25 × 100 = 2,500; D = 1,000; 2,500 / 3,500 = 0.714285... -> 71.4%
    expect(inputs.equityWeight).toBe(71.4);
  });

  it("lists a missing industry and shows the Industrials fallback in the dropdown", () => {
    const { industry: _i, ...rest } = full;
    const { inputs, missing } = applyLiveData({ ...DEFAULT_INPUTS, industry: "Healthcare" }, rest);
    expect(inputs.industry).toBe("Industrials"); // not the previous company's Healthcare
    expect(missing).toEqual(["daEstimated", "industry"]);
    // Blank text from Yahoo counts as missing too.
    expect(applyLiveData(DEFAULT_INPUTS, { ...full, industry: " " }).missing).toContain("industry");
  });

  it("treats non-numeric values as missing", () => {
    const data = { ...full, beta: null, free_cash_flow: Number.NaN } as unknown as LiveData;
    const { missing } = applyLiveData(DEFAULT_INPUTS, data);
    expect(missing).toEqual(["baseFCF", "beta", "daEstimated"]);
  });
});

describe("withoutEdited", () => {
  const all: MissingField[] = ["currentPrice", "currency", "sharesOutstanding", "baseFCF", "netDebt", "beta", "totalDebt"];

  it("removes only the field edited by hand", () => {
    expect(withoutEdited(all, "beta")).toEqual(["currentPrice", "currency", "sharesOutstanding", "baseFCF", "netDebt", "totalDebt"]);
    expect(withoutEdited(all, "netDebt")).not.toContain("netDebt");
  });

  it("removes the gross-debt note when the equity weight is edited", () => {
    expect(withoutEdited(all, "equityWeight")).not.toContain("totalDebt");
  });

  it("removes the industry notice when the industry is chosen by hand", () => {
    expect(withoutEdited(["beta", "industry"], "industry")).toEqual(["beta"]);
  });

  it("leaves the list unchanged for other fields", () => {
    expect(withoutEdited(all, "wacc")).toBe(all);
    expect(withoutEdited(all, "fcfGrowthRate")).toBe(all);
    expect(withoutEdited(["beta"], "baseFCF")).toEqual(["beta"]);
  });
});

describe("missingNotices", () => {
  it("gives net debt its own danger notice, first", () => {
    const n = missingNotices("en", ["beta", "netDebt"], "USD");
    expect(n.map((x) => [x.key, x.level])).toEqual([["netDebt", "danger"], ["placeholders", "warning"]]);
    expect(n[1].text).toBe("Not received from Yahoo: Beta (β). Placeholder values were used (0, beta 1.0): enter the real ones manually.");
  });

  it("does not mention placeholder values when only the currency is missing", () => {
    const n = missingNotices("en", ["currency"], "EUR");
    expect(n.map((x) => x.key)).toEqual(["currency"]);
    expect(n[0].text).toBe("Price currency not received from Yahoo: the previous one (EUR) was kept. Check that it is right.");
    expect(n[0].text).not.toContain("Placeholder");
  });

  it("shows the missing-industry notice in both modes, not in the placeholder list", () => {
    for (const fcff of [false, true]) {
      const n = missingNotices("en", ["industry"], "USD", fcff);
      expect(n).toEqual([{ key: "industry", level: "warning", text: "Industry not received from Yahoo: set to Industrials. Choose the right one." }]);
    }
  });

  it("lists placeholders and the currency separately when both are missing", () => {
    const n = missingNotices("it", ["currency", "baseFCF"], "EUR");
    expect(n.map((x) => x.key)).toEqual(["placeholders", "currency"]);
    expect(n[0].text).not.toContain("Valuta");
    expect(n[1].text).toContain("(EUR)");
  });

  it("is empty when nothing is missing, and the gross-debt note disappears after editing the weight", () => {
    expect(missingNotices("de", [], "EUR")).toEqual([]);
    expect(missingNotices("en", withoutEdited(["totalDebt"], "equityWeight"), "EUR")).toEqual([]);
  });
});

// Made-up numbers with as many decimals as Yahoo sends (not real company data).
describe("rounding of fetched values", () => {
  it("rounds amounts to 0.1 M, shares to 3 decimals, price and beta to 2", () => {
    const { inputs } = applyLiveData(DEFAULT_INPUTS, {
      ...full,
      current_price: 187.456789, // -> 187.46
      shares_outstanding: 424.357381, // 424,357.381 thousandths -> 424.357
      free_cash_flow: 105658.376192, // 1,056,583.76 tenths -> 105,658.4
      net_debt: -10772.09984, // 107,720.998 tenths -> -10,772.1 (away from zero)
      beta: 1.23456, // -> 1.23
    });
    expect(inputs.currentPrice).toBe(187.46);
    expect(inputs.sharesOutstanding).toBe(424.357);
    expect(inputs.baseFCF).toBe(105658.4);
    expect(inputs.netDebt).toBe(-10772.1);
    expect(inputs.beta).toBe(1.23);
  });

  it("keeps 4 decimals for prices below 1", () => {
    // 0.123456 × 10,000 = 1,234.56 -> 1,235 -> 0.1235
    const { inputs } = applyLiveData(DEFAULT_INPUTS, { ...full, current_price: 0.123456 });
    expect(inputs.currentPrice).toBe(0.1235);
  });

  it("rounds a pence price before converting it, without float noise", () => {
    // 1,234.567 GBp -> 1,234.57 GBp -> / 100 = 12.3457 GBP
    const { inputs } = applyLiveData(DEFAULT_INPUTS, { ...full, current_price: 1234.567, currency: "GBp", financial_currency: "GBP" });
    expect(inputs.currentPrice).toBe(12.3457);
  });

  it("rounds halves away from zero and never returns -0", () => {
    expect(roundTo(2.5, 0)).toBe(3);
    expect(roundTo(-2.5, 0)).toBe(-3);
    expect(Object.is(roundTo(-0.04, 1), 0)).toBe(true);
  });
});

// Operating (FCFF) inputs from the fetch. Made-up numbers, not real company data.
describe("operating inputs from the fetch", () => {
  it("fills revenue, both EBIT margins and D&A, rounded, and marks D&A as an estimate", () => {
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, {
      ...full,
      total_revenue: 105658.376192, // -> 105,658.4 (0.1 M)
      operating_margin: 12.3456, // -> 12.35 (2 decimals); Y5 = Y1
      da_pct_revenue: 4.00000000000001, // float noise from 0.165 − 0.125 -> 4
    });
    expect(inputs.baseRevenue).toBe(105658.4);
    expect(inputs.ebitMarginStart).toBe(12.35);
    expect(inputs.ebitMarginEnd).toBe(12.35);
    expect(inputs.daPctRevenue).toBe(4);
    expect(missing).toEqual(["daEstimated"]);
  });

  it("never keeps the previous company's operating values when they are missing", () => {
    const { total_revenue: _r, operating_margin: _m, da_pct_revenue: _d, ...rest } = full;
    // DEFAULT_INPUTS (previous company): revenue 78,000, margins 12 -> 14, D&A 4
    const { inputs, missing } = applyLiveData(DEFAULT_INPUTS, rest);
    expect(inputs.baseRevenue).toBe(0);
    expect(inputs.ebitMarginStart).toBe(0);
    expect(inputs.ebitMarginEnd).toBe(0);
    expect(inputs.daPctRevenue).toBe(0);
    expect(missing).toEqual(["baseRevenue", "ebitMargin", "daPctRevenue"]);
    // Revenue 0 blocks the FCFF calculation until it is entered by hand.
    expect(calculateDCF({ ...inputs, valuationMode: "fcff" })).toBeNull();
  });

  it("removes the margin, revenue and D&A entries when those inputs are edited", () => {
    const m: MissingField[] = ["baseRevenue", "ebitMargin", "daPctRevenue", "daEstimated"];
    expect(withoutEdited(m, "ebitMarginEnd")).toEqual(["baseRevenue", "daPctRevenue", "daEstimated"]);
    expect(withoutEdited(m, "baseRevenue")).toEqual(["ebitMargin", "daPctRevenue", "daEstimated"]);
    expect(withoutEdited(m, "daPctRevenue")).toEqual(["baseRevenue", "ebitMargin"]);
  });

  it("shows the operating notices only in FCFF mode", () => {
    const m: MissingField[] = ["beta", "baseRevenue", "daEstimated"];
    const simple = missingNotices("en", m, "USD");
    expect(simple.map((n) => n.key)).toEqual(["placeholders"]);
    expect(simple[0].text).toBe("Not received from Yahoo: Beta (β). Placeholder values were used (0, beta 1.0): enter the real ones manually.");
    const fcff = missingNotices("en", m, "USD", true);
    expect(fcff.map((n) => n.key)).toEqual(["placeholders", "daEstimated"]);
    expect(fcff[0].text).toContain("Beta (β), Base-Year Revenue ($M)");
    expect(fcff[1].text).toBe("D&A (% of revenue) is an estimate from Yahoo: EBITDA margin − EBIT margin, last 12 months. Verify it.");
  });
});

describe("fcffFetchReminder", () => {
  it("adds the last-12-months note only when revenue and EBIT margin were both received", () => {
    expect(ttmReceived(["daEstimated"])).toBe(true);
    expect(ttmReceived(["baseRevenue"])).toBe(false);
    expect(ttmReceived(["ebitMargin"])).toBe(false);
    expect(fcffFetchReminder("en", "EXM", true)).toBe(
      "Revenue growth, capex and net working capital are not fetched: update them for EXM. Revenue and EBIT margin are from the last 12 months (Y5 margin = Y1).",
    );
    expect(fcffFetchReminder("en", "EXM", false)).toBe(
      "Revenue growth, capex and net working capital are not fetched: update them for EXM.",
    );
  });
});
