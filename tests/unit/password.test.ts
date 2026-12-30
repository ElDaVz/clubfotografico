import { describe, expect, it } from "vitest";
import {
  hashPassword,
  validatePassword,
  verifyPassword,
} from "../../src/modules/authentication/password";

describe("passwords", () => {
  it("requires long administrator passwords without composition rules", () => {
    for (const password of [
      "una frase larga y fácil de recordar",
      "🌋".repeat(15),
      "a".repeat(128),
    ])
      expect(() => validatePassword(password, "admin")).not.toThrow();
    for (const password of ["Xela#2027", "a".repeat(14), "a".repeat(129), null])
      expect(() => validatePassword(password, "admin")).toThrow();
  });
  it("lets members use eight characters with a number and a special one", () => {
    for (const password of ["Xela#202", "ñandú-19", "una frase con 3 fotos!"])
      expect(() => validatePassword(password, "member")).not.toThrow();
    for (const password of [
      "Xel#202",
      "solo letras largas",
      "Quetzal2027",
      "volcán_volcán",
      "camión 2027",
      `1!${"a".repeat(127)}`,
      null,
    ])
      expect(() => validatePassword(password, "member")).toThrow();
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
