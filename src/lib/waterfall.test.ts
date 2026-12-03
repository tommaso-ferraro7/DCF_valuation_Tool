import { describe, it, expect } from "vitest";
import { waterfallRows } from "./waterfall";
import type { DCFResult } from "./dcf";

// Only rows[].pvFCF and pvTerminalValue are read.
const fake = (pvs: number[], pvTV: number) =>
  ({ rows: pvs.map((pvFCF, k) => ({ year: k + 1, pvFCF })), pvTerminalValue: pvTV }) as unknown as DCFResult;

const expectRange = (got: [number, number], low: number, high: number) => {
  expect(got[0]).toBeCloseTo(low, 4);
  expect(got[1]).toBeCloseTo(high, 4);
};

describe("waterfallRows", () => {
  it("positive steps stack up from zero", () => {
    // 100, 100, 100, 100, 100 then TV 500 -> EV 1000
    const w = waterfallRows(fake([100, 100, 100, 100, 100], 500));
    expect(w.map((r) => r.name)).toEqual(["Y1", "Y2", "Y3", "Y4", "Y5", "TV", "EV"]);
    expectRange(w[0].range, 0, 100);
    expectRange(w[4].range, 400, 500);
    expectRange(w[5].range, 500, 1000);
    expectRange(w[6].range, 0, 1000);
    expect(w[6].value).toBeCloseTo(1000, 4);
  });

  it("negative steps go down, and a step can cross zero (case C2 of dcf.test.ts)", () => {
    // PVs -192.7273, -130.9401, -55.5503, 19.2706, 97.1210; PV(TV) 1238.2930
    // Running total: -192.7273, -323.6674, -379.2177, -359.9471, -262.8261, then 975.4669
    const w = waterfallRows(fake([-192.7273, -130.9401, -55.5503, 19.2706, 97.121], 1238.293));
    expectRange(w[0].range, -192.7273, 0);
    expectRange(w[1].range, -323.6674, -192.7273);
    expectRange(w[2].range, -379.2177, -323.6674);
    expectRange(w[3].range, -379.2177, -359.9471);
    expectRange(w[4].range, -359.9471, -262.8261);
    expectRange(w[5].range, -262.8261, 975.4669); // TV bar crosses zero
    expectRange(w[6].range, 0, 975.4669);
    expect(w[0].value).toBeCloseTo(-192.7273, 4); // signed value kept for the tooltip
  });

  it("negative EV goes below zero", () => {
    // 5 x -100 and TV -500 -> EV -1000
    const w = waterfallRows(fake([-100, -100, -100, -100, -100], -500));
    expectRange(w[5].range, -1000, -500);
    expectRange(w[6].range, -1000, 0);
  });
});
