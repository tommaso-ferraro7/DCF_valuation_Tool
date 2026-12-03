import { describe, it, expect } from "vitest";
import type { DCFResult } from "./dcf";
import { pvSplit } from "./pvSplit";

// Made-up amounts in millions; only the fields read by pvSplit matter.
const result = (sumPV: number, pvTerminalValue: number): DCFResult =>
  ({ sumPV, pvTerminalValue, enterpriseValue: sumPV + pvTerminalValue }) as DCFResult;

describe("pvSplit", () => {
  it("gives the shares of EV when both parts are positive", () => {
    // EV = 2,000 + 8,000 = 10,000 -> 20% flows, 80% TV
    expect(pvSplit(result(2000, 8000))).toEqual({ flows: 2000, tv: 8000, flowsPct: 20, tvPct: 80 });
  });

  it("gives no shares when the explicit-period flows are negative in total", () => {
    // EV = −500 + 9,500 = 9,000 > 0, but TV would be 105.6% of EV
    expect(pvSplit(result(-500, 9500))).toEqual({ flows: -500, tv: 9500, flowsPct: null, tvPct: null });
  });

  it("gives no shares when the terminal value or the EV is negative", () => {
    expect(pvSplit(result(3000, -1000)).tvPct).toBeNull();
    expect(pvSplit(result(-3000, -1000)).flowsPct).toBeNull();
  });

  it("handles an EV of zero", () => {
    expect(pvSplit(result(0, 0)).flowsPct).toBeNull();
  });
});
