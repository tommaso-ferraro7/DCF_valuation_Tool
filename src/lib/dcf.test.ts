import { describe, it, expect } from "vitest";
import { adjustedBeta, calculateDCF, calculateWACC, generateSensitivityGrid, linearPath, projectCashFlows, type DCFInputs } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";

// All reference values were computed outside the app with an independent script.
// Monetary values are in millions, rates are percent numbers (10 = 10%).
const DIGITS = 4;

const mustCalc = (i: DCFInputs) => {
  const r = calculateDCF(i);
  if (r === null) throw new Error("calculateDCF returned null");
  return r;
};

describe("calculateWACC", () => {
  it("matches the hand-computed WACC for the default inputs", () => {
    // Cost of equity (CAPM) = rf + beta * ERP = 2.5 + 1.1 * 5.5 = 8.55
    // After-tax cost of debt = 3.5 * (1 - 0.25) = 2.625
    // Weights: equity 70%, debt 30%
    // WACC = 0.7 * 8.55 + 0.3 * 2.625 = 5.985 + 0.7875 = 6.7725
    const w = calculateWACC(DEFAULT_INPUTS);
    expect(w.costOfEquity).toBeCloseTo(8.55, DIGITS);
    expect(w.afterTaxCostOfDebt).toBeCloseTo(2.625, DIGITS);
    expect(w.wacc).toBeCloseTo(6.7725, DIGITS);
    expect(w.debtWeight).toBeCloseTo(30, DIGITS);
    // The Blume adjustment is off by default: the raw beta is used.
    expect(w.betaUsed).toBeCloseTo(1.1, DIGITS);
  });

  it("uses the Blume-adjusted beta when the option is on", () => {
    // Adjusted beta = 0.67 * 1.1 + 0.33 = 0.737 + 0.33 = 1.067
    // Cost of equity = 2.5 + 1.067 * 5.5 = 2.5 + 5.8685 = 8.3685
    // WACC = 0.7 * 8.3685 + 0.3 * 2.625 = 5.85795 + 0.7875 = 6.64545
    const w = calculateWACC({ ...DEFAULT_INPUTS, useAdjustedBeta: true });
    expect(w.betaUsed).toBeCloseTo(1.067, DIGITS);
    expect(w.costOfEquity).toBeCloseTo(8.3685, DIGITS);
    expect(w.wacc).toBeCloseTo(6.64545, DIGITS);
  });
});

describe("adjustedBeta (Blume)", () => {
  it("matches hand-computed values", () => {
    // 0.67 * 1.5 + 0.33 = 1.005 + 0.33 = 1.335
    expect(adjustedBeta(1.5)).toBeCloseTo(1.335, DIGITS);
    // 0.67 * (-0.248) + 0.33 = -0.16616 + 0.33 = 0.16384
    expect(adjustedBeta(-0.248)).toBeCloseTo(0.16384, DIGITS);
    // A beta of 1 stays 1: 0.67 + 0.33 = 1
    expect(adjustedBeta(1)).toBeCloseTo(1, DIGITS);
  });
});

// Case A (made-up numbers): flat FCF of 100, no growth, WACC 10%, TGR 0%,
// no net debt, 10 shares, price 100.
const caseA: DCFInputs = {
  ...DEFAULT_INPUTS,
  baseFCF: 100,
  fcfGrowthRate: 0,
  wacc: 10,
  terminalGrowthRate: 0,
  netDebt: 0,
  sharesOutstanding: 10,
  currentPrice: 100,
  useWaccDecomposition: false,
};

describe("calculateDCF - case A (flat FCF, made-up numbers)", () => {
  it("end-of-year convention", () => {
    // sumPV = 100 * (1/1.1 + 1/1.1^2 + ... + 1/1.1^5) = 100 * 3.790787 = 379.0787
    // TV = FCF5 * (1 + 0) / (0.10 - 0) = 100 / 0.1 = 1000
    // PV(TV) = 1000 / 1.1^5 = 1000 / 1.61051 = 620.9213
    // EV = 379.0787 + 620.9213 = 1000 (a flat perpetuity of 100 at 10%)
    // Value per share = (1000 - 0) / 10 = 100 -> upside 0% -> FAIRLY_VALUED
    const r = mustCalc({ ...caseA, useMidYear: false });
    expect(r.sumPV).toBeCloseTo(379.0787, DIGITS);
    expect(r.terminalValue).toBeCloseTo(1000, DIGITS);
    expect(r.pvTerminalValue).toBeCloseTo(620.9213, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(1000, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(100, DIGITS);
    expect(r.verdict).toBe("FAIRLY_VALUED");
  });

  it("mid-year convention", () => {
    // Exponents are t - 0.5, so every PV is multiplied by 1.1^0.5 = 1.0488088
    // sumPV = 379.0787 * 1.0488088 = 397.5811
    // PV(TV) = 1000 / 1.1^4.5 = 620.9213 * 1.0488088 = 651.2278
    // EV = 397.5811 + 651.2278 = 1048.8088
    // Value per share = 1048.8088 / 10 = 104.8809
    // Upside = (104.8809 - 100) / 100 = 4.8809% -> within +-5% -> FAIRLY_VALUED
    const r = mustCalc({ ...caseA, useMidYear: true });
    expect(r.sumPV).toBeCloseTo(397.5811, DIGITS);
    expect(r.terminalValue).toBeCloseTo(1000, DIGITS);
    expect(r.pvTerminalValue).toBeCloseTo(651.2278, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(1048.8088, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(104.8809, DIGITS);
    expect(r.upsideDownside).toBeCloseTo(4.8809, DIGITS);
    expect(r.verdict).toBe("FAIRLY_VALUED");
  });
});

// Case B: the app's default inputs (made-up example values) with an explicit WACC of 9%.
// FCF 6200, growth 7%, TGR 2.5%, net debt 8500, 800 shares, price 155.
const caseB: DCFInputs = { ...DEFAULT_INPUTS, wacc: 9, useWaccDecomposition: false };

describe("calculateDCF - case B (default inputs, WACC 9%)", () => {
  it("mid-year convention", () => {
    // FCF5 = 6200 * 1.07^5 = 6200 * 1.4025517 = 8695.8207
    // sumPV = sum over t=1..5 of 6200 * 1.07^t / 1.09^(t - 0.5) = 30626.3834
    // TV = 8695.8207 * 1.025 / (0.09 - 0.025) = 137126.4038
    // PV(TV) = 137126.4038 / 1.09^4.5 = 93046.8866
    // EV = 30626.3834 + 93046.8866 = 123673.2700
    // Value per share = (123673.2700 - 8500) / 800 = 143.9666
    // Upside = (143.9666 - 155) / 155 = -7.1183% -> OVERVALUED
    const r = mustCalc({ ...caseB, useMidYear: true });
    expect(r.rows[4].fcf).toBeCloseTo(8695.8207, DIGITS);
    expect(r.sumPV).toBeCloseTo(30626.3834, DIGITS);
    expect(r.terminalValue).toBeCloseTo(137126.4038, DIGITS);
    expect(r.pvTerminalValue).toBeCloseTo(93046.8866, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(123673.27, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(143.9666, DIGITS);
    expect(r.upsideDownside).toBeCloseTo(-7.1183, DIGITS);
    expect(r.verdict).toBe("OVERVALUED");
  });

  it("end-of-year convention", () => {
    // sumPV = sum over t=1..5 of 6200 * 1.07^t / 1.09^t = 29334.7550
    // TV = 137126.4038 (same as mid-year)
    // PV(TV) = 137126.4038 / 1.09^5 = 137126.4038 / 1.5386240 = 89122.7537
    // EV = 29334.7550 + 89122.7537 = 118457.5087
    // Value per share = (118457.5087 - 8500) / 800 = 137.4469
    // Upside = (137.4469 - 155) / 155 = -11.3246% -> OVERVALUED
    const r = mustCalc({ ...caseB, useMidYear: false });
    expect(r.rows[4].fcf).toBeCloseTo(8695.8207, DIGITS);
    expect(r.sumPV).toBeCloseTo(29334.755, DIGITS);
    expect(r.terminalValue).toBeCloseTo(137126.4038, DIGITS);
    expect(r.pvTerminalValue).toBeCloseTo(89122.7537, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(118457.5087, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(137.4469, DIGITS);
    expect(r.upsideDownside).toBeCloseTo(-11.3246, DIGITS);
    expect(r.verdict).toBe("OVERVALUED");
  });
});

describe("calculateDCF - invalid inputs return null", () => {
  it.each([
    ["TGR equal to WACC", { wacc: 9, terminalGrowthRate: 9 }],
    ["TGR greater than WACC", { wacc: 9, terminalGrowthRate: 10 }],
    ["zero shares", { sharesOutstanding: 0 }],
    ["negative shares", { sharesOutstanding: -5 }],
    ["zero price", { currentPrice: 0 }],
    ["NaN shares", { sharesOutstanding: NaN }],
  ] as const)("%s", (_label, override) => {
    expect(calculateDCF({ ...caseB, ...override })).toBeNull();
  });
});

describe("calculateDCF - verdict thresholds (+-5%)", () => {
  // Case A end-of-year gives a value per share of exactly 100; only the price changes.
  it("upside just above +5% is UNDERVALUED", () => {
    // Upside = (100 - 95.2) / 95.2 = 5.0420% > 5
    const r = mustCalc({ ...caseA, useMidYear: false, currentPrice: 95.2 });
    expect(r.upsideDownside).toBeCloseTo(5.042, 3);
    expect(r.verdict).toBe("UNDERVALUED");
  });

  it("downside just below -5% is OVERVALUED", () => {
    // Upside = (100 - 105.3) / 105.3 = -5.0332% < -5
    const r = mustCalc({ ...caseA, useMidYear: false, currentPrice: 105.3 });
    expect(r.upsideDownside).toBeCloseTo(-5.0332, 3);
    expect(r.verdict).toBe("OVERVALUED");
  });
});

describe("calculateDCF - base FCF <= 0 gives no verdict (NOT_MEANINGFUL)", () => {
  it("negative flat FCF: mirror image of case A", () => {
    // Case A with FCF -100 instead of 100, end-of-year:
    // sumPV = -100 * 3.790787 = -379.0787
    // TV = -100 / 0.1 = -1000; PV(TV) = -1000 / 1.61051 = -620.9213
    // EV = -1000; value per share = -1000 / 10 = -100
    // Upside = (-100 - 100) / 100 = -200% -> would be OVERVALUED, but FCF <= 0 -> NOT_MEANINGFUL
    const r = mustCalc({ ...caseA, useMidYear: false, baseFCF: -100 });
    expect(r.sumPV).toBeCloseTo(-379.0787, DIGITS);
    expect(r.terminalValue).toBeCloseTo(-1000, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(-1000, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(-100, DIGITS);
    expect(r.upsideDownside).toBeCloseTo(-200, DIGITS);
    expect(r.verdict).toBe("NOT_MEANINGFUL");
  });

  it("negative FCF with positive growth: the losses grow and the terminal value is negative", () => {
    // FCF -100, growth 5%, WACC 9%, TGR 2.5%, no net debt, 10 shares, price 100, end-of-year.
    // FCF1..5 = -105, -110.25, -115.7625, -121.5506, -127.6282
    // sumPV = sum of FCFt / 1.09^t = -447.5745
    // TV = -127.6282 * 1.025 / (0.09 - 0.025) = -2012.5978
    // PV(TV) = -2012.5978 / 1.09^5 = -2012.5978 / 1.538624 = -1308.0505
    // EV = -447.5745 - 1308.0505 = -1755.6250; value per share = -175.5625
    const r = mustCalc({ ...caseA, useMidYear: false, baseFCF: -100, fcfGrowthRate: 5, wacc: 9, terminalGrowthRate: 2.5 });
    expect(r.rows[4].fcf).toBeCloseTo(-127.6282, DIGITS);
    expect(r.sumPV).toBeCloseTo(-447.5745, DIGITS);
    expect(r.terminalValue).toBeCloseTo(-2012.5978, DIGITS);
    expect(r.pvTerminalValue).toBeCloseTo(-1308.0505, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(-1755.625, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(-175.5625, DIGITS);
    expect(r.verdict).toBe("NOT_MEANINGFUL");
  });

  it("zero FCF: value per share is minus net debt per share", () => {
    // All FCF, TV and EV are 0; equity = 0 - 50 = -50; value per share = -50 / 10 = -5
    const r = mustCalc({ ...caseA, baseFCF: 0, netDebt: 50 });
    expect(r.enterpriseValue).toBeCloseTo(0, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(-5, DIGITS);
    expect(r.verdict).toBe("NOT_MEANINGFUL");
  });

  it("slightly positive FCF keeps the normal verdict", () => {
    // Case A end-of-year with FCF 1: EV = 1 / 0.1 = 10; value per share = 10 / 10 = 1
    // Upside = (1 - 100) / 100 = -99% -> OVERVALUED
    const r = mustCalc({ ...caseA, useMidYear: false, baseFCF: 1 });
    expect(r.intrinsicValuePerShare).toBeCloseTo(1, DIGITS);
    expect(r.verdict).toBe("OVERVALUED");
  });

  it("negative equity with positive FCF keeps the normal verdict", () => {
    // Case A end-of-year: EV = 1000; net debt 2000 -> equity = -1000; value per share = -100
    // Upside = (-100 - 100) / 100 = -200% -> OVERVALUED (no block: FCF > 0)
    const r = mustCalc({ ...caseA, useMidYear: false, netDebt: 2000 });
    expect(r.equityValue).toBeCloseTo(-1000, DIGITS);
    expect(r.verdict).toBe("OVERVALUED");
  });
});

describe("generateSensitivityGrid", () => {
  const inputs: DCFInputs = { ...caseB, useMidYear: true };
  const grid = generateSensitivityGrid(inputs);

  it("is a 5x5 grid", () => {
    expect(grid).toHaveLength(5);
    grid.forEach((row) => expect(row).toHaveLength(5));
  });

  it("centre cell is the base case and matches calculateDCF", () => {
    const centre = grid[2][2];
    expect(centre.isBase).toBe(true);
    expect(centre.wacc).toBe(9);
    expect(centre.tgr).toBe(2.5);
    expect(centre.intrinsicValue).toBeCloseTo(mustCalc(inputs).intrinsicValuePerShare, DIGITS);
    const others = grid.flat().filter((c) => c !== centre);
    expect(others.every((c) => !c.isBase)).toBe(true);
  });

  it("value per share falls as WACC rises (same column)", () => {
    // Rows are WACC 8, 8.5, 9, 9.5, 10
    for (let col = 0; col < 5; col++) {
      for (let row = 1; row < 5; row++) {
        expect(grid[row][col].intrinsicValue!).toBeLessThan(grid[row - 1][col].intrinsicValue!);
      }
    }
  });

  it("value per share rises as TGR rises (same row)", () => {
    // Columns are TGR 2, 2.25, 2.5, 2.75, 3
    for (let row = 0; row < 5; row++) {
      for (let col = 1; col < 5; col++) {
        expect(grid[row][col].intrinsicValue!).toBeGreaterThan(grid[row][col - 1].intrinsicValue!);
      }
    }
  });

  it("cells with WACC <= TGR have a null value", () => {
    // WACC 3 / TGR 2.5 gives WACC 2..4 and TGR 2..3, so some cells have WACC <= TGR
    const tight = generateSensitivityGrid({ ...inputs, wacc: 3, terminalGrowthRate: 2.5 });
    const cells = tight.flat();
    expect(cells.some((c) => c.wacc <= c.tgr)).toBe(true);
    cells.forEach((c) => {
      if (c.wacc <= c.tgr) expect(c.intrinsicValue).toBeNull();
      else expect(c.intrinsicValue).not.toBeNull();
    });
  });
});

describe("calculateDCF - simple mode extras", () => {
  it("reports the terminal value share of EV and no implied multiple", () => {
    // Case A end-of-year: PV(TV) = 620.9213, EV = 1000 -> share = 62.09213%
    const r = mustCalc({ ...caseA, useMidYear: false });
    expect(r.valuationMode).toBe("simple");
    expect(r.operating).toBeUndefined();
    expect(r.tvShareOfEV).toBeCloseTo(62.0921, DIGITS);
    expect(r.impliedTvMultiple).toBeNull();
  });

  it("ignores the operating (FCFF) inputs", () => {
    const changed = mustCalc({ ...caseB, baseRevenue: 1, ebitMarginStart: -50, nwcPctRevenue: 90 });
    expect(changed.enterpriseValue).toBeCloseTo(mustCalc(caseB).enterpriseValue, DIGITS);
  });

  it("missing valuationMode (older saved inputs) means simple mode", () => {
    const old = { ...caseB, valuationMode: undefined } as unknown as DCFInputs;
    expect(mustCalc(old).enterpriseValue).toBeCloseTo(mustCalc(caseB).enterpriseValue, DIGITS);
  });
});

describe("linearPath", () => {
  it("goes in a straight line from year 1 to year 5", () => {
    // step = (end - start) / 4
    expect(linearPath(30, 10, 1)).toBeCloseTo(30, DIGITS);
    expect(linearPath(30, 10, 2)).toBeCloseTo(25, DIGITS); // 30 - 5
    expect(linearPath(30, 10, 3)).toBeCloseTo(20, DIGITS);
    expect(linearPath(30, 10, 5)).toBeCloseTo(10, DIGITS);
    expect(linearPath(-10, 15, 2)).toBeCloseTo(-3.75, DIGITS); // -10 + 25 / 4
    expect(linearPath(20, 20, 4)).toBeCloseTo(20, DIGITS);
  });
});

// Operating (FCFF) mode, made-up numbers: WACC 10%, TGR 2%, tax 25%, no net debt,
// 10 shares, price 100, end-of-year unless stated. Base-year revenue 1000.
const fcffBase: DCFInputs = {
  ...DEFAULT_INPUTS,
  valuationMode: "fcff",
  wacc: 10,
  terminalGrowthRate: 2,
  taxRate: 25,
  netDebt: 0,
  sharesOutstanding: 10,
  currentPrice: 100,
  useWaccDecomposition: false,
  useMidYear: false,
  baseRevenue: 1000,
};

// Case C1: revenue growth 10% -> 10%, EBIT margin 20% -> 20%, D&A 5%, capex 7%, NWC 10%.
const caseC1: DCFInputs = {
  ...fcffBase,
  revenueGrowthStart: 10,
  revenueGrowthEnd: 10,
  ebitMarginStart: 20,
  ebitMarginEnd: 20,
  daPctRevenue: 5,
  capexPctRevenue: 7,
  nwcPctRevenue: 10,
};

// Case C2: revenue growth 30% -> 10%, EBIT margin -10% -> 15%, D&A 4%, capex 8%, NWC 10%.
const caseC2: DCFInputs = {
  ...fcffBase,
  revenueGrowthStart: 30,
  revenueGrowthEnd: 10,
  ebitMarginStart: -10,
  ebitMarginEnd: 15,
  daPctRevenue: 4,
  capexPctRevenue: 8,
  nwcPctRevenue: 10,
};

describe("calculateDCF - FCFF mode, case C1 (steady growth and margin)", () => {
  it("year 1 build-up", () => {
    // Revenue1 = 1000 * 1.10 = 1100; EBIT = 20% * 1100 = 220
    // Taxes = 25% * 220 = 55; NOPAT = 220 - 55 = 165
    // D&A = 5% * 1100 = 55; capex = 7% * 1100 = 77; ΔNWC = 10% * (1100 - 1000) = 10
    // FCFF1 = 165 + 55 - 77 - 10 = 133
    const y1 = mustCalc(caseC1).operating![0];
    expect(y1.revenue).toBeCloseTo(1100, DIGITS);
    expect(y1.ebit).toBeCloseTo(220, DIGITS);
    expect(y1.taxes).toBeCloseTo(55, DIGITS);
    expect(y1.nopat).toBeCloseTo(165, DIGITS);
    expect(y1.da).toBeCloseTo(55, DIGITS);
    expect(y1.capex).toBeCloseTo(77, DIGITS);
    expect(y1.deltaNwc).toBeCloseTo(10, DIGITS);
    expect(y1.fcff).toBeCloseTo(133, DIGITS);
  });

  it("end-of-year valuation", () => {
    // Every line scales with revenue, so FCFF grows 10% a year: FCFF5 = 133 * 1.1^4 = 194.7253
    // Growth = WACC, so every PV = 133 / 1.1 = 120.9091; sumPV = 5 * 120.9091 = 604.5455
    // TV = 194.7253 * 1.02 / (0.10 - 0.02) = 2482.7476
    // PV(TV) = 2482.7476 / 1.1^5 = 2482.7476 / 1.61051 = 1541.5909
    // EV = 604.5455 + 1541.5909 = 2146.1364; value per share = 2146.1364 / 10 = 214.6136
    // TV share = 1541.5909 / 2146.1364 = 71.831%
    // EBITDA5 = (20% + 5%) * 1610.51 = 402.6275; implied multiple = 2482.7476 / 402.6275 = 6.1664
    const r = mustCalc(caseC1);
    expect(r.valuationMode).toBe("fcff");
    r.rows.forEach((row) => expect(row.pvFCF).toBeCloseTo(120.9091, DIGITS));
    expect(r.rows[0].fcf).toBeCloseTo(133, DIGITS);
    expect(r.rows[4].fcf).toBeCloseTo(194.7253, DIGITS);
    expect(r.sumPV).toBeCloseTo(604.5455, DIGITS);
    expect(r.terminalValue).toBeCloseTo(2482.7476, DIGITS);
    expect(r.pvTerminalValue).toBeCloseTo(1541.5909, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(2146.1364, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(214.6136, DIGITS);
    expect(r.tvShareOfEV).toBeCloseTo(71.831, 3);
    expect(r.operating![4].ebitda).toBeCloseTo(402.6275, DIGITS);
    expect(r.impliedTvMultiple).toBeCloseTo(6.1664, DIGITS);
    // Upside = (214.6136 - 100) / 100 = 114.6% -> UNDERVALUED
    expect(r.verdict).toBe("UNDERVALUED");
  });
});

describe("calculateDCF - FCFF mode, case C2 (fast growth, losses turning into profits)", () => {
  it("operating build-up, year by year", () => {
    // Growth 30, 25, 20, 15, 10%; margin -10, -3.75, 2.5, 8.75, 15%
    // Y1: revenue 1300; EBIT -130; no tax on a loss -> NOPAT -130
    //     FCFF = -130 + 52 - 104 - 30 = -212
    // Y2: revenue 1625; EBIT -60.9375 -> NOPAT -60.9375
    //     FCFF = -60.9375 + 65 - 130 - 32.5 = -158.4375
    // Y3: revenue 1950; EBIT 48.75; tax 12.1875 -> NOPAT 36.5625
    //     FCFF = 36.5625 + 78 - 156 - 32.5 = -73.9375
    // Y4: revenue 2242.5; EBIT 196.21875; tax 49.0546875 -> NOPAT 147.1640625
    //     FCFF = 147.1640625 + 89.7 - 179.4 - 29.25 = 28.2140625
    // Y5: revenue 2466.75; EBIT 370.0125; tax 92.503125 -> NOPAT 277.509375
    //     FCFF = 277.509375 + 98.67 - 197.34 - 22.425 = 156.414375
    const op = mustCalc(caseC2).operating!;
    expect(op.map((r) => r.revenue)).toEqual([1300, 1625, 1950, 2242.5, 2466.75].map((v) => expect.closeTo(v, DIGITS)));
    expect(op[0].taxes).toBe(0);
    expect(op[0].nopat).toBeCloseTo(-130, DIGITS);
    expect(op[1].taxes).toBe(0);
    expect(op[2].taxes).toBeCloseTo(12.1875, DIGITS);
    const fcff = [-212, -158.4375, -73.9375, 28.2140625, 156.414375];
    op.forEach((r, k) => expect(r.fcff).toBeCloseTo(fcff[k], DIGITS));
    expect(projectCashFlows(caseC2).map((v) => Number(v.toFixed(4)))).toEqual([-212, -158.4375, -73.9375, 28.2141, 156.4144]);
  });

  it("end-of-year valuation", () => {
    // PV = -192.7273, -130.9401, -55.5503, 19.2706, 97.1210 -> sumPV = -262.8261
    // TV = 156.414375 * 1.02 / 0.08 = 1994.2833
    // PV(TV) = 1994.2833 / 1.61051 = 1238.2930
    // EV = -262.8261 + 1238.2930 = 975.4669; value per share = 97.5467
    // TV share = 1238.2930 / 975.4669 = 126.94% (above 100%: the explicit flows are negative in total)
    // EBITDA5 = (15% + 4%) * 2466.75 = 468.6825; implied multiple = 1994.2833 / 468.6825 = 4.2551
    const r = mustCalc(caseC2);
    expect(r.sumPV).toBeCloseTo(-262.8261, DIGITS);
    expect(r.terminalValue).toBeCloseTo(1994.2833, DIGITS);
    expect(r.pvTerminalValue).toBeCloseTo(1238.293, DIGITS);
    expect(r.enterpriseValue).toBeCloseTo(975.4669, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(97.5467, DIGITS);
    expect(r.tvShareOfEV).toBeCloseTo(126.9436, DIGITS);
    expect(r.impliedTvMultiple).toBeCloseTo(4.2551, DIGITS);
    // Negative early flows do not block the verdict: FCFF5 > 0.
    // Upside = (97.5467 - 100) / 100 = -2.45% -> FAIRLY_VALUED
    expect(r.verdict).toBe("FAIRLY_VALUED");
  });
});

describe("calculateDCF - FCFF mode, mid-year convention", () => {
  it.each([
    ["C1", caseC1],
    ["C2", caseC2],
  ] as const)("%s: mid-year EV = end-of-year EV * 1.1^0.5", (_label, c) => {
    // All exponents (TV included) shift by 0.5, so every PV is multiplied by 1.1^0.5 = 1.0488088
    const end = mustCalc({ ...c, useMidYear: false });
    const mid = mustCalc({ ...c, useMidYear: true });
    expect(mid.enterpriseValue).toBeCloseTo(end.enterpriseValue * Math.pow(1.1, 0.5), DIGITS);
  });

  it("C1 mid-year values", () => {
    // EV = 2146.1364 * 1.0488088 = 2250.8868; value per share = 225.0887
    const r = mustCalc({ ...caseC1, useMidYear: true });
    expect(r.enterpriseValue).toBeCloseTo(2250.8868, DIGITS);
    expect(r.intrinsicValuePerShare).toBeCloseTo(225.0887, DIGITS);
  });
});

describe("calculateDCF - FCFF mode, edge cases", () => {
  it("FCFF of year 5 below zero gives NOT_MEANINGFUL and no implied multiple", () => {
    // C1 with margin -10%: Y1 EBIT -110, no tax; FCFF1 = -110 + 55 - 77 - 10 = -142
    // Every line scales with revenue -> FCFF5 = -142 * 1.1^4 = -207.9022 < 0
    // EBITDA5 = (-10% + 5%) * 1610.51 < 0 -> multiple null; EV < 0 -> TV share null
    const r = mustCalc({ ...caseC1, ebitMarginStart: -10, ebitMarginEnd: -10 });
    expect(r.rows[0].fcf).toBeCloseTo(-142, DIGITS);
    expect(r.rows[4].fcf).toBeCloseTo(-207.9022, DIGITS);
    expect(r.verdict).toBe("NOT_MEANINGFUL");
    expect(r.impliedTvMultiple).toBeNull();
    expect(r.tvShareOfEV).toBeNull();
  });

  it("FCFF of year 5 equal to zero gives NOT_MEANINGFUL", () => {
    // Margin 0, D&A = capex, NWC 0 -> every FCFF is 0, EV = 0
    const r = mustCalc({ ...caseC1, ebitMarginStart: 0, ebitMarginEnd: 0, daPctRevenue: 5, capexPctRevenue: 5, nwcPctRevenue: 0 });
    expect(r.enterpriseValue).toBeCloseTo(0, DIGITS);
    expect(r.verdict).toBe("NOT_MEANINGFUL");
    expect(r.tvShareOfEV).toBeNull();
  });

  it("negative base FCF does not matter in FCFF mode", () => {
    const r = mustCalc({ ...caseC1, baseFCF: -500 });
    expect(r.enterpriseValue).toBeCloseTo(2146.1364, DIGITS);
    expect(r.verdict).toBe("UNDERVALUED");
  });

  it.each([
    ["zero revenue", 0],
    ["negative revenue", -100],
    ["NaN revenue", NaN],
  ] as const)("%s returns null", (_label, baseRevenue) => {
    expect(calculateDCF({ ...caseC1, baseRevenue })).toBeNull();
  });

  it("zero revenue does not block simple mode", () => {
    expect(calculateDCF({ ...caseB, baseRevenue: 0 })).not.toBeNull();
  });

  it("sensitivity grid centre matches calculateDCF in FCFF mode", () => {
    const grid = generateSensitivityGrid(caseC1);
    expect(grid[2][2].intrinsicValue).toBeCloseTo(214.6136, DIGITS);
  });
});
