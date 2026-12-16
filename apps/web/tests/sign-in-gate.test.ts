import { describe, expect, it } from "vitest";
import { decideConsoleGate } from "../src/lib/sign-in-gate";

describe("console gate", () => {
  it("waits while the identity provider loads", () => {
    expect(decideConsoleGate({ isLoaded: false, isSignedIn: false, hasSession: false })).toBe("checking");
  });

  it("opens the identity provider directly when nobody is signed in", () => {
    expect(decideConsoleGate({ isLoaded: true, isSignedIn: false, hasSession: false })).toBe(
      "opening-sign-in",
    );
  });

  it("never shows its own sign-in panel for a signed-out person with a stale session", () => {
    expect(decideConsoleGate({ isLoaded: true, isSignedIn: false, hasSession: true })).toBe(
      "opening-sign-in",
    );
  });

  it("opens the workspace once signed in but before the session is joined", () => {
    expect(decideConsoleGate({ isLoaded: true, isSignedIn: true, hasSession: false })).toBe(
      "opening-workspace",
    );
  });

  it("shows the console when signed in with a session", () => {
    expect(decideConsoleGate({ isLoaded: true, isSignedIn: true, hasSession: true })).toBe("console");
  });
});
