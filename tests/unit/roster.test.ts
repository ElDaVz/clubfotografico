import { describe, expect, it } from "vitest";
import {
  checkCapacity,
  parseRoster,
} from "../../src/modules/membership/roster";

describe("roster import", () => {
  it("parses UTF-8 BOM, quoted names, and existing divisions", () => {
    const rows = parseRoster(
      '\ufeffnombre,division\n"Persona, Uno",A\nPersona Dos,C\n',
    );
    expect(rows.map((row) => [row.name, row.division])).toEqual([
      ["Persona, Uno", "A"],
      ["Persona Dos", "C"],
    ]);
  });
  it("rejects malformed imports instead of silently changing rows", () => {
    for (const csv of [
      "name,division\nUno,A",
      '"nombre,division"\nUno,A',
      "nombre,division\n",
      "nombre,division\nUno,D",
      "nombre,division\nUno,A,extra",
      'nombre,division\n"unterminated,A',
      "x".repeat(48_001),
    ]) {
      expect(() => parseRoster(csv)).toThrow();
    }
  });
  it("rejects duplicate names despite case and whitespace differences", () => {
    expect(() =>
      parseRoster("nombre,division\nPersona Uno,A\nPERSONA   UNO,C"),
    ).toThrow(/duplicado/);
  });
  it("enforces active capacity while allowing inactive roster history", () => {
    const incoming = parseRoster("nombre,division\nPersona Nueva,A");
    const existing = Array.from({ length: 8 }, () => ({
      division: "A" as const,
      active: true,
    }));
    expect(() => checkCapacity(existing, incoming)).toThrow(/8 socios/);
    existing[0].active = false;
    expect(() => checkCapacity(existing, incoming)).not.toThrow();
    expect(() =>
      checkCapacity([], parseRoster("nombre,division\nUno,C\nDos,C")),
    ).not.toThrow();
  });
});
