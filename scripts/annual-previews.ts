/**
 * Rebuilds the light copies and blurred hints of the bundled annual archive.
 * Run it after adding or replacing a file in public/photographs/annual/.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { blurredHint } from "../src/modules/media/processing";

const folder = "public/photographs/annual";
await mkdir(join(folder, "light"), { recursive: true });
const hints: Record<string, string> = {};
for (const file of (await readdir(folder)).sort()) {
  if (!file.endsWith(".webp")) continue;
  const light = await sharp(await readFile(join(folder, file)))
    .resize({ width: 1200, height: 1200, fit: "inside" })
    .webp({ quality: 76, effort: 6 })
    .toBuffer();
  await writeFile(join(folder, "light", file), light);
  hints[file.replace(/\.webp$/, "")] = await blurredHint(light);
}
await writeFile(
  "src/shared/annual-hints.json",
  `${JSON.stringify(hints, null, 2)}\n`,
);
console.log(`Copias ligeras: ${Object.keys(hints).length}.`);
