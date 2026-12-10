/**
 * Error texts sent to the browser. Pure code (no Deno or network APIs), so it
 * can be unit-tested with Vitest. Used by index.ts.
 *
 * Only a PublicError's message reaches the response: it never contains a URL,
 * cookie or crumb. Any other error becomes GENERIC_ERROR, and its full detail
 * goes only to the Supabase logs.
 */

/** An error whose message is safe to send to the browser: no URL, cookie or crumb. */
export class PublicError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "PublicError";
  }
}

/** Yahoo answered with an HTTP error: short text with the code only. */
export const yahooHttpError = (status: number, ticker: string): PublicError =>
  new PublicError(`Yahoo returned ${status} for ${ticker}`, status);

export const GENERIC_ERROR = "Unexpected error while fetching data";

/** Text for the response: a PublicError's message, else a generic text (details go to the logs). */
export const publicMessage = (err: unknown): string =>
  err instanceof PublicError ? err.message : GENERIC_ERROR;

/**
 * The text without the crumb query parameter, for the Supabase logs. Works on a
 * bare URL and on an error message that contains one ("…?a=1&crumb=x): reset"):
 * the crumb value stops at &, #, a space or ")". Other parameters and the rest
 * of the text are kept as written.
 */
export const withoutCrumb = (text: string): string =>
  text.replace(/([?&])crumb=[^&#\s)]*(&?)/g, (_m, sep: string, next: string) => (next ? sep : ""));
