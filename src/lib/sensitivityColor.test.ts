import { describe, it, expect } from "vitest";
import { MAX_ALPHA, MIN_ALPHA, sensitivityAlpha, sensitivityCellLook } from "./sensitivityColor";

describe("sensitivityAlpha", () => {
  it("gives no tint inside the ±5% fair band, edges included", () => {
    expect(sensitivityAlpha(0)).toBe(0);
    expect(sensitivityAlpha(5)).toBe(0);
    expect(sensitivityAlpha(-5)).toBe(0);
  });

  it("grows linearly from 0.12 just above 5% to 0.55 at 40%", () => {
    // 22.5%: (22.5 − 5) / (40 − 5) = 0.5 -> 0.12 + 0.5 × 0.43 = 0.335
    expect(sensitivityAlpha(22.5)).toBe(0.335);
    expect(sensitivityAlpha(-22.5)).toBe(0.335);
    // 12%: (12 − 5) / 35 = 0.2 -> 0.12 + 0.2 × 0.43 = 0.206
    expect(sensitivityAlpha(12)).toBe(0.206);
    expect(sensitivityAlpha(40)).toBe(MAX_ALPHA);
  });

  it("stops at the maximum beyond 40%", () => {
    expect(sensitivityAlpha(150)).toBe(MAX_ALPHA);
    expect(sensitivityAlpha(-90)).toBe(MAX_ALPHA);
  });

  it("starts from the minimum just outside the band", () => {
    expect(sensitivityAlpha(5.0001)).toBeCloseTo(MIN_ALPHA, 3);
  });
});

describe("sensitivityCellLook", () => {
  it("uses the muted style when no value can be computed", () => {
    expect(sensitivityCellLook(null)).toEqual({ className: "bg-muted text-muted-foreground" });
  });

  it("has no background inside the fair band", () => {
    expect(sensitivityCellLook(3).style).toBeUndefined();
  });

  it("tints green above the price and red below, keeping the theme text color", () => {
    expect(sensitivityCellLook(22.5)).toEqual({
      className: "text-foreground",
      style: { backgroundColor: "hsl(var(--success) / 0.335)" },
    });
    expect(sensitivityCellLook(-50).style).toEqual({ backgroundColor: "hsl(var(--destructive) / 0.55)" });
  });
});
