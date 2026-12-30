import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { normalizeUsername } from "../src/modules/authentication/credentials";
import { accounts } from "../src/modules/authentication/schema";
import { divisions } from "../src/modules/competitions/rules";
import { MAX_BYTES } from "../src/modules/media/rules";
import {
  checkMonthPhotos,
  publishMonth,
} from "../src/modules/publishing/import";
import { parseMonthList } from "../src/modules/publishing/import-list";
import { closeDatabase, database } from "../src/shared/db";
import { AppError } from "../src/shared/errors";

const usage =
  "Uso: import-month.ts <carpeta> [--publish --admin <usuario> [--approved-titles]]";

async function contents(path: string, name: string) {
  return readFile(path).catch(() => {
    throw new AppError(`No se encontró ${name}.`);
  });
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      publish: { type: "boolean", default: false },
      "approved-titles": { type: "boolean", default: false },
      admin: { type: "string" },
    },
  });
  if (positionals.length !== 1 || (values.publish && !values.admin))
    throw new AppError(usage);
  const folder = resolve(positionals[0]);
  const month = parseMonthList(
    (await contents(resolve(folder, "lista.csv"), "lista.csv")).toString(),
    (await contents(resolve(folder, "mes.json"), "mes.json")).toString(),
  );
  console.log(`Revisando ${month.photos.length} fotografías…`);
  const photos = await checkMonthPhotos(month, async (file) => {
    const path = resolve(folder, "fotos", file);
    const info = await stat(path).catch(() => null);
    if (!info?.isFile()) throw new AppError(`No se encontró fotos/${file}.`);
    if (info.size > MAX_BYTES)
      throw new AppError(`${file}: pesa más de 35 MB.`);
    return readFile(path);
  });

  console.log(`\n${month.title} · ${month.year}, jornada ${month.month}`);
  for (const division of divisions) {
    const own = month.photos.filter((photo) => photo.division === division);
    if (!own.length) continue;
    const { theme, category } = month.divisions[division]!;
    console.log(
      `\nDivisión ${division} · ${own.length} fotografías · ${category === "bw" ? "Blanco y negro" : "Color"} · ${theme || "SIN TEMA"}`,
    );
    for (const photo of own
      .filter((item) => item.place)
      .sort((left, right) => left.place! - right.place!))
      console.log(
        `  ${photo.place}.º ${photo.title} — ${photo.author ?? "Autor por identificar"}${photo.monthly ? " ★ Foto del mes" : ""}`,
      );
  }
  const provisional = month.photos.filter((photo) => photo.provisionalTitle);
  const unknown = month.photos.filter((photo) => !photo.author);
  console.log(`\nTítulos provisionales: ${provisional.length}`);
  for (const photo of provisional)
    console.log(`  ${photo.file}: ${photo.title}`);
  console.log(`Autores por identificar: ${unknown.length}`);
  for (const photo of unknown) console.log(`  ${photo.file}: ${photo.title}`);

  if (!values.publish)
    console.log("\nTodo en orden. No se publicó nada; agrega --publish.");
  else {
    if (provisional.length && !values["approved-titles"])
      throw new AppError(
        "Hay títulos provisionales. Apruébalos y agrega --approved-titles.",
      );
    const [account] = await database()
      .select()
      .from(accounts)
      .where(eq(accounts.username, normalizeUsername(values.admin)));
    if (!account) throw new AppError("No existe ese administrador.");
    const result = await publishMonth(
      {
        id: account.id,
        version: account.credentialVersion,
        issuedAt: Date.now(),
      },
      month,
      photos,
    );
    console.log(
      result.changed
        ? `\nPublicado. Fotografías nuevas: ${result.added}; retiradas: ${result.removed}.`
        : "\nLa publicación ya estaba igual; no hubo cambios.",
    );
  }
} catch (error) {
  const invalid =
    error instanceof Error &&
    "code" in error &&
    String(error.code).startsWith("ERR_PARSE_ARGS");
  console.error(
    error instanceof AppError
      ? error.message
      : invalid
        ? usage
        : "No fue posible completar la carga. Revisa la base de datos y el almacenamiento.",
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
