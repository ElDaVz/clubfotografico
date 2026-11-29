import { describe, expect, it } from "vitest";
import {
  hashPassword,
  validatePassword,
  verifyPassword,
} from "../../src/modules/authentication/password";

describe("passwords", () => {
  it("accepts long phrases and Unicode without composition rules", () => {
    expect(() =>
      validatePassword("una frase larga y fácil de recordar"),
    ).not.toThrow();
    expect(() => validatePassword("🌋".repeat(15))).not.toThrow();
    expect(() => validatePassword("a".repeat(128))).not.toThrow();
    for (const password of ["a".repeat(14), "a".repeat(129), null])
      expect(() => validatePassword(password)).toThrow();
  });
  it("salts hashes and verifies only the matching password", async () => {
    const password = "una frase larga y fácil de recordar";
    const first = await hashPassword(password);
    expect(first).not.toContain(password);
    expect(first).not.toBe(await hashPassword(password));
    expect(await verifyPassword(password, first)).toBe(true);
    expect(
      await verifyPassword("otra frase suficientemente larga", first),
    ).toBe(false);
    expect(await verifyPassword(password, null)).toBe(false);
    expect(await verifyPassword(password, "malformed")).toBe(false);
  }, 20_000);
});
