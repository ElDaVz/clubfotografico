import { expect, it } from "vitest";
import { publicationMonth } from "../../src/modules/publishing/presentation";

it.each([
  [2, "febrero de 2026"],
  [11, "noviembre de 2026"],
] as const)(
  "labels jornada %s by its league month even when celebrated in another year",
  (jornada, expected) => {
    const publication = {
      seasonYear: 2026,
      jornada,
      date: "2027-01-01T01:00:00Z",
    };
    expect(publicationMonth(publication)).toBe(expected);
  },
);
