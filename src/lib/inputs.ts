import type { DCFInputs } from "./dcf";
import { DEFAULT_INPUTS } from "./constants";

/**
 * Inputs saved in the browser (or in a scenario) before a field existed lack that field.
 * Missing fields take the default value, so the calculation never sees undefined
 * (a missing valuationMode becomes "simple").
 */
export const withDefaults = (saved: Partial<DCFInputs> | null | undefined): DCFInputs => ({
  ...DEFAULT_INPUTS,
  ...(saved ?? {}),
});
