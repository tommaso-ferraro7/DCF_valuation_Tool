import { createSupabase } from "./client";

describe("createSupabase", () => {
  it("returns null without a URL or a key, so the app starts without .env", () => {
    expect(createSupabase(undefined, undefined)).toBeNull();
    expect(createSupabase("", "")).toBeNull();
    expect(createSupabase("https://example.supabase.co", undefined)).toBeNull();
    expect(createSupabase(undefined, "publishable-key")).toBeNull();
    expect(createSupabase("   ", "publishable-key")).toBeNull();
  });

  it("returns a client with the functions API when both values are set", () => {
    // Made-up URL and key: creating the client sends no request.
    const client = createSupabase("https://example.supabase.co", "publishable-key");
    expect(client).not.toBeNull();
    expect(typeof client!.functions.invoke).toBe("function");
  });
});
