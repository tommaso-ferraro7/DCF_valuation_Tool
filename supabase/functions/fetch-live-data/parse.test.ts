import { describe, it, expect } from "vitest";
import { daPctFrom, netDebtFrom, num, parseQuoteSummary } from "./parse";

// All numbers below are made up. Yahoo sends amounts in currency units;
// the function returns them in millions.
const raw = (v: number) => ({ raw: v, fmt: String(v) });

describe("num", () => {
  it("reads plain numbers and { raw } objects, rejects the rest", () => {
    expect(num(5)).toBe(5);
    expect(num(raw(7.5))).toBe(7.5);
    expect(num({ fmt: "7.5" })).toBeUndefined();
    expect(num("7.5")).toBeUndefined();
    expect(num(Number.NaN)).toBeUndefined();
  });
});

describe("netDebtFrom", () => {
  it("is total debt minus total cash", () => {
    // 100,000,000 − 30,000,000 = 70,000,000
    expect(netDebtFrom({ totalDebt: raw(100_000_000), totalCash: raw(30_000_000) })).toBe(70_000_000);
  });

  it("is negative for a net cash position", () => {
    // 20,000,000 − 50,000,000 = −30,000,000
    expect(netDebtFrom({ totalDebt: raw(20_000_000), totalCash: raw(50_000_000) })).toBe(-30_000_000);
  });

  it("is undefined when cash is missing (never cash = 0)", () => {
    expect(netDebtFrom({ totalDebt: raw(100_000_000) })).toBeUndefined();
  });

  it("is undefined when debt is missing", () => {
    expect(netDebtFrom({ totalCash: raw(30_000_000) })).toBeUndefined();
  });
});

describe("daPctFrom", () => {
  it("is EBITDA margin minus operating margin, in percent", () => {
    // (0.20 − 0.15) × 100 = 5
    expect(daPctFrom({ ebitdaMargins: raw(0.2), operatingMargins: raw(0.15) })).toBeCloseTo(5, 10);
  });

  it("is 0 when the two margins are equal", () => {
    expect(daPctFrom({ ebitdaMargins: raw(0.1), operatingMargins: raw(0.1) })).toBe(0);
  });

  it("is undefined when the difference is negative", () => {
    expect(daPctFrom({ ebitdaMargins: raw(0.1), operatingMargins: raw(0.12) })).toBeUndefined();
  });

  it("is undefined when a margin is missing", () => {
    expect(daPctFrom({ ebitdaMargins: raw(0.2) })).toBeUndefined();
    expect(daPctFrom({ operatingMargins: raw(0.15) })).toBeUndefined();
  });
});

describe("parseQuoteSummary", () => {
  const result0 = {
    price: { longName: "Example Corp", regularMarketPrice: raw(50), currency: "USD", marketCap: raw(5_000_000_000) },
    defaultKeyStatistics: { sharesOutstanding: raw(100_000_000), beta: raw(1.2) },
    summaryProfile: { industry: "Software - Application" },
    financialData: {
      financialCurrency: "EUR",
      totalDebt: raw(1_500_000_000),
      totalCash: raw(2_000_000_000),
      freeCashflow: raw(300_000_000),
      totalRevenue: raw(4_000_000_000),
      operatingMargins: raw(0.125),
      ebitdaMargins: raw(0.165),
    },
    // Since late 2024 Yahoo returns only dates here: it must be ignored.
    balanceSheetHistory: { balanceSheetStatements: [{ maxAge: 1, endDate: 1767139200 }] },
  };

  it("returns debt, cash and net debt in millions, in the statements currency", () => {
    const r = parseQuoteSummary(result0, "EXM");
    // 1,500,000,000 / 1e6 = 1,500; 2,000,000,000 / 1e6 = 2,000
    // net debt = 1,500 − 2,000 = −500 (net cash)
    expect(r.total_debt).toBe(1500);
    expect(r.total_cash).toBe(2000);
    expect(r.net_debt).toBe(-500);
    expect(r.financial_currency).toBe("EUR");
  });

  it("converts the other amounts to millions and keeps price and beta as they are", () => {
    const r = parseQuoteSummary(result0, "EXM");
    expect(r.success).toBe(true);
    expect(r.company_name).toBe("Example Corp");
    expect(r.current_price).toBe(50);
    expect(r.currency).toBe("USD");
    expect(r.shares_outstanding).toBe(100);  // 100,000,000 / 1e6
    expect(r.market_cap).toBe(5000);         // 5,000,000,000 / 1e6
    expect(r.free_cash_flow).toBe(300);      // 300,000,000 / 1e6
    expect(r.beta).toBe(1.2);
    expect(r.industry).toBe("Software - Application");
  });

  it("returns revenue in millions, operating margin and estimated D&A in percent", () => {
    const r = parseQuoteSummary(result0, "EXM");
    expect(r.total_revenue).toBe(4000);             // 4,000,000,000 / 1e6
    expect(r.operating_margin).toBe(12.5);          // 0.125 × 100
    expect(r.da_pct_revenue).toBeCloseTo(4, 10);    // (0.165 − 0.125) × 100
  });

  it("leaves revenue, margin and D&A undefined when Yahoo does not send them", () => {
    const r = parseQuoteSummary({ ...result0, financialData: {} }, "EXM");
    expect(r.total_revenue).toBeUndefined();
    expect(r.operating_margin).toBeUndefined();
    expect(r.da_pct_revenue).toBeUndefined();
  });

  it("leaves net debt undefined when cash is missing, but still sends the debt", () => {
    const r = parseQuoteSummary(
      { ...result0, financialData: { totalDebt: raw(1_500_000_000) } },
      "EXM",
    );
    expect(r.total_debt).toBe(1500);
    expect(r.total_cash).toBeUndefined();
    expect(r.net_debt).toBeUndefined();
  });

  it("sends the sector when the industry is missing", () => {
    const r = parseQuoteSummary({ ...result0, summaryProfile: { sector: "Financial Services" } }, "EXM");
    expect(r.industry).toBe("Financial Services");
  });

  it("leaves the industry undefined when Yahoo sends neither industry nor sector", () => {
    expect(parseQuoteSummary({ ...result0, summaryProfile: {} }, "EXM").industry).toBeUndefined();
    expect(parseQuoteSummary({ ...result0, summaryProfile: { industry: "", sector: " " } }, "EXM").industry).toBeUndefined();
    expect(parseQuoteSummary({}, "EXM").industry).toBeUndefined();
  });

  it("falls back to the chart price and the ticker as name", () => {
    const r = parseQuoteSummary({}, "EXM", { regularMarketPrice: 12.5 });
    expect(r.current_price).toBe(12.5);
    expect(r.company_name).toBe("EXM");
    expect(r.net_debt).toBeUndefined();
  });
});
