import { describe, expect, it } from "vitest";
import { SecretBox } from "@mediatic/integrations";
import { randomBytes } from "node:crypto";

describe("SecretBox", () => {
  const key = randomBytes(32).toString("base64");

  it("round trips a token", () => {
    const box = new SecretBox(key);
    const secret = box.encrypt("provider-token-value");
    expect(box.decrypt(secret)).toBe("provider-token-value");
  });

  it("produces a different ciphertext each time", () => {
    const box = new SecretBox(key);
    const first = box.encrypt("same-value");
    const second = box.encrypt("same-value");
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(first.iv).not.toBe(second.iv);
  });

  it("rejects a key of the wrong length", () => {
    expect(() => new SecretBox(randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
  });

  it("fails to decrypt with the wrong key", () => {
    const encrypted = new SecretBox(key).encrypt("secret");
    const other = new SecretBox(randomBytes(32).toString("base64"));
    expect(() => other.decrypt(encrypted)).toThrow();
  });
});
