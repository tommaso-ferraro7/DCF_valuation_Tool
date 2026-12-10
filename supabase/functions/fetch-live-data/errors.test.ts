import { describe, it, expect } from "vitest";
import { GENERIC_ERROR, PublicError, publicMessage, withoutCrumb, yahooHttpError } from "./errors";

// The crumbs and URLs below are made up, in the same shape as the real ones.
describe("yahooHttpError", () => {
  it("is a short public text with the HTTP code", () => {
    const err = yahooHttpError(404, "XYZ");
    expect(err).toBeInstanceOf(PublicError);
    expect(err.message).toBe("Yahoo returned 404 for XYZ");
    expect(err.status).toBe(404);
  });
});

describe("publicMessage", () => {
  it("returns a PublicError's own text", () => {
    expect(publicMessage(new PublicError("Failed to obtain Yahoo Finance session cookie"))).toBe(
      "Failed to obtain Yahoo Finance session cookie",
    );
    expect(publicMessage(yahooHttpError(429, "AAPL"))).toBe("Yahoo returned 429 for AAPL");
  });

  it("hides any other error, e.g. a network error that carries the URL", () => {
    const net = new TypeError(
      "error sending request for url (https://query2.finance.yahoo.com/v10/finance/quoteSummary/AAPL?modules=price&crumb=abc123): connection reset",
    );
    const msg = publicMessage(net);
    expect(msg).toBe(GENERIC_ERROR);
    expect(msg).not.toMatch(/http|yahoo\.com|crumb/i);
  });

  it("gives the generic text for values that are not errors", () => {
    expect(publicMessage("x")).toBe(GENERIC_ERROR);
    expect(publicMessage(undefined)).toBe(GENERIC_ERROR);
  });
});

describe("withoutCrumb", () => {
  const base = "https://query2.finance.yahoo.com/v10/finance/quoteSummary/APPL";

  it("removes a crumb at the end", () => {
    expect(withoutCrumb(`${base}?modules=price,summaryDetail&crumb=uJf%2FeLn`)).toBe(
      `${base}?modules=price,summaryDetail`,
    );
  });

  it("removes a crumb in the middle or at the start", () => {
    expect(withoutCrumb(`${base}?interval=1d&crumb=abc&range=5d`)).toBe(`${base}?interval=1d&range=5d`);
    expect(withoutCrumb(`${base}?crumb=abc&interval=1d`)).toBe(`${base}?interval=1d`);
    expect(withoutCrumb(`${base}?crumb=abc`)).toBe(base);
  });

  it("removes the crumb from an error message and keeps the rest of the text", () => {
    expect(withoutCrumb(`error sending request for url (${base}?modules=price&crumb=abc123): connection reset`)).toBe(
      `error sending request for url (${base}?modules=price): connection reset`,
    );
  });

  it("leaves a URL without crumb unchanged", () => {
    expect(withoutCrumb(`${base}?modules=price`)).toBe(`${base}?modules=price`);
    expect(withoutCrumb(`${base}?mycrumb=1`)).toBe(`${base}?mycrumb=1`);
  });
});
