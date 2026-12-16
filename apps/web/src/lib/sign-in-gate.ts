export type ConsoleGate = "checking" | "opening-sign-in" | "opening-workspace" | "console";

export interface ConsoleGateInput {
  isLoaded: boolean;
  isSignedIn: boolean;
  hasSession: boolean;
}

/**
 * Decides what the console route shows before the console itself.
 *
 * A signed-out person goes straight to the identity provider, so there is no
 * panel of our own between the console address and the sign-in form.
 */
export function decideConsoleGate(input: ConsoleGateInput): ConsoleGate {
  if (!input.isLoaded) return "checking";
  if (!input.isSignedIn) return "opening-sign-in";
  if (!input.hasSession) return "opening-workspace";
  return "console";
}
