import { describe, it, expect } from "vitest";
import { growthLabel, modelLabel } from "./scenarioView";
import { DEFAULT_INPUTS } from "./constants";

const fcff = { ...DEFAULT_INPUTS, valuationMode: "fcff" as const, revenueGrowthStart: 6, revenueGrowthEnd: 3 };

describe("scenario labels", () => {
  it("simple mode: translated model name and FCF growth", () => {
    expect(modelLabel("en", DEFAULT_INPUTS)).toBe("Simple");
    expect(modelLabel("it", DEFAULT_INPUTS)).toBe("Semplice");
    expect(growthLabel(DEFAULT_INPUTS)).toBe("7.0%");
  });

  it("FCFF mode: FCFF and revenue growth year 1 → year 5", () => {
    expect(modelLabel("de", fcff)).toBe("FCFF");
    expect(growthLabel(fcff)).toBe("6.0%→3.0%");
  });
});
