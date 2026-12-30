import { parse } from "csv-parse/sync";
import { AppError } from "../../shared/errors";
import { UNIDENTIFIED_AUTHOR } from "../../shared/photo-credit";
import {
  divisions,
  nominalPeriod,
  type Category,
  type Division,
} from "../competitions/rules";
import { podiumLimit } from "../judging/rules";

const columns = [
  "archivo",
  "titulo",
  "titulo_provisional",
  "autor",
  "division",
  "lugar",
  "foto_del_mes",
] as const;

export type ListedPhoto = {
  file: string;
  title: string;
  provisionalTitle: boolean;
  author: string | null;
  division: Division;
  place: number | null;
  monthly: boolean;
};
export type MonthList = {
  title: string;
  year: number;
  month: number;
  divisions: Partial<Record<Division, { theme: string; category: Category }>>;
  photos: ListedPhoto[];
};

function clean(value: string) {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}
function yes(value: string, label: string) {
  const answer = clean(value).toLowerCase();
  if (["", "no"].includes(answer)) return false;
  if (["si", "sí", "x"].includes(answer)) return true;
  throw new AppError(`${label}: usa "sí" o déjalo vacío.`);
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function parseMonth(json: string): Omit<MonthList, "photos"> {
  let value: Record<string, unknown>;
  try {
    value = object(JSON.parse(json.replace(/^\uFEFF/, "")));
  } catch {
    throw new AppError("mes.json no es un JSON válido.");
  }
  const { year, month } = nominalPeriod(value.temporada, value.jornada);
  const title = typeof value.titulo === "string" ? clean(value.titulo) : "";
  if (!title || title.length > 120)
    throw new AppError("mes.json: escribe un título de hasta 120 caracteres.");
  const configured: MonthList["divisions"] = {};
  for (const [name, raw] of Object.entries(object(value.divisiones))) {
    const division = divisions.find((item) => item === name);
    if (!division) throw new AppError(`mes.json: división ${name} inválida.`);
    const { tema, categoria } = object(raw);
    if (categoria !== "color" && categoria !== "bn")
      throw new AppError(
        `mes.json: la categoría de la división ${name} debe ser "color" o "bn".`,
      );
    const theme = typeof tema === "string" ? clean(tema) : "";
    if (theme.length > 200)
      throw new AppError(`mes.json: el tema de ${name} es demasiado largo.`);
    configured[division] = {
      theme,
      category: categoria === "bn" ? "bw" : "color",
    };
  }
  return { title, year, month, divisions: configured };
}

/** Validates everything that can be known before opening a photograph. */
export function parseMonthList(csv: string, json: string): MonthList {
  const month = parseMonth(json);
  let records: string[][];
  try {
    records = parse(csv, { bom: true, skip_empty_lines: true });
  } catch {
    throw new AppError(
      "lista.csv inválida: revisa que cada fila tenga siete columnas.",
    );
  }
  if (records[0]?.map(clean).join(",") !== columns.join(","))
    throw new AppError(`lista.csv: usa las columnas ${columns.join(",")}.`);
  if (records.length < 2 || records.length > 301)
    throw new AppError("lista.csv: incluye entre 1 y 300 fotografías.");
  const files = new Set<string>();
  const places = new Set<string>();
  const photos = records.slice(1).map((record, index): ListedPhoto => {
    const row = `Fila ${index + 2}`;
    const [file, title, provisional, author, rawDivision, rawPlace, monthly] =
      record.map(clean);
    // A plain name inside fotos/, so the list can never reach another folder.
    if (!/^[^/\\]+\.jpe?g$/i.test(file))
      throw new AppError(`${row}: escribe el nombre de un archivo JPEG.`);
    if (files.has(file.toLowerCase()))
      throw new AppError(`${row}: el archivo ${file} está repetido.`);
    files.add(file.toLowerCase());
    if (!title || title.length > 120)
      throw new AppError(`${row}: escribe un título de hasta 120 caracteres.`);
    if (author.length > 120)
      throw new AppError(`${row}: el autor es demasiado largo.`);
    const division = divisions.find((item) => item === rawDivision);
    if (!division)
      throw new AppError(`${row}: la división debe ser Master, A, B o C.`);
    if (!month.divisions[division])
      throw new AppError(`mes.json: falta la división ${division}.`);
    const place = rawPlace ? Number(rawPlace) : null;
    if (
      place !== null &&
      (!Number.isInteger(place) || place < 1 || place > podiumLimit(division))
    )
      throw new AppError(
        `${row}: el lugar en ${division} va de 1 a ${podiumLimit(division)}.`,
      );
    if (place !== null) {
      const key = `${division}-${place}`;
      if (places.has(key))
        throw new AppError(
          `${row}: el lugar ${place} de ${division} está repetido.`,
        );
      places.add(key);
    }
    return {
      file,
      title,
      provisionalTitle: yes(provisional, `${row}, titulo_provisional`),
      author:
        !author || author.toLowerCase() === UNIDENTIFIED_AUTHOR.toLowerCase()
          ? null
          : author,
      division,
      place,
      monthly: yes(monthly, `${row}, foto_del_mes`),
    };
  });
  const winners = photos.filter((photo) => photo.monthly);
  if (winners.length !== 1)
    throw new AppError("lista.csv: marca exactamente una Foto del mes.");
  if (winners[0].place !== 1)
    throw new AppError(
      "La Foto del mes debe ser el primer lugar de su división.",
    );
  return { ...month, photos };
}
