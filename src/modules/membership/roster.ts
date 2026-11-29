import { parse } from "csv-parse/sync";
import { AppError, text } from "../../shared/errors";

export type Division = "Master" | "A" | "B" | "C";
export type ImportRow = { name: string; nameKey: string; division: Division };
export const capacities = { Master: 3, A: 8, B: 10 } as const;

export function memberName(value: unknown) {
  return text(value, "Nombre", 120).normalize("NFKC").replace(/\s+/g, " ");
}
export function nameKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

export function parseRoster(csv: unknown): ImportRow[] {
  if (typeof csv !== "string" || Buffer.byteLength(csv) > 48_000)
    throw new AppError("El CSV supera el límite de 48 KB.");
  let records: string[][];
  try {
    records = parse(csv, {
      bom: true,
      skip_empty_lines: true,
      max_record_size: 1000,
    });
  } catch {
    throw new AppError("CSV inválido. Usa la plantilla con nombre y división.");
  }
  if (
    records.length < 2 ||
    records.length > 501 ||
    records[0].length !== 2 ||
    records[0].join(",") !== "nombre,division"
  ) {
    throw new AppError(
      "Usa las columnas nombre,division y entre 1 y 500 socios.",
    );
  }
  const seen = new Set<string>();
  return records.slice(1).map((record, index) => {
    if (record.length !== 2)
      throw new AppError(`Fila ${index + 2}: se requieren dos columnas.`);
    const name = memberName(record[0]);
    const key = nameKey(name);
    if (seen.has(key))
      throw new AppError(
        `Fila ${index + 2}: nombre duplicado; requiere revisión.`,
      );
    seen.add(key);
    const division = record[1] as Division;
    if (!["Master", "A", "B", "C"].includes(division))
      throw new AppError(`Fila ${index + 2}: división inválida.`);
    return { name, nameKey: key, division };
  });
}

export function checkCapacity(
  existing: { division: Division; active: boolean }[],
  incoming: ImportRow[],
) {
  for (const division of ["Master", "A", "B"] as const) {
    const count =
      existing.filter((row) => row.active && row.division === division).length +
      incoming.filter((row) => row.division === division).length;
    if (count > capacities[division])
      throw new AppError(
        `La división ${division} admite ${capacities[division]} socios activos.`,
      );
  }
}
