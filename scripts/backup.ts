import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { buffer } from "node:stream/consumers";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { storageClient } from "../src/modules/media/storage";

// Database copies live beside the private photographs, never on the server only.
const prefix = "backups/";
const keepDays = 30;
const Bucket = process.env.S3_BUCKET;

async function copies() {
  const found: { key: string; date: Date }[] = [];
  let ContinuationToken: string | undefined;
  do {
    const page = await storageClient().send(
      new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken }),
    );
    for (const item of page.Contents ?? [])
      if (item.Key && item.LastModified)
        found.push({ key: item.Key, date: item.LastModified });
    ContinuationToken = page.NextContinuationToken;
  } while (ContinuationToken);
  return found.sort((a, b) => a.key.localeCompare(b.key));
}

async function save() {
  const Body = await buffer(process.stdin);
  // Custom-format PostgreSQL dumps always start with this signature.
  if (Body.subarray(0, 5).toString("latin1") !== "PGDMP")
    throw new Error("La copia recibida no es válida.");
  const Key = `${prefix}${new Date().toISOString().replaceAll(":", "-")}.dump`;
  await storageClient().send(new PutObjectCommand({ Bucket, Key, Body }));
  const limit = Date.now() - keepDays * 86_400_000;
  const expired = (await copies()).filter(
    (copy) => copy.key !== Key && copy.date.getTime() < limit,
  );
  for (const copy of expired)
    await storageClient().send(
      new DeleteObjectCommand({ Bucket, Key: copy.key }),
    );
  console.error(`Copia guardada: ${Key} (${Body.length} bytes).`);
}

async function read(requested?: string) {
  const available = await copies();
  const copy = requested
    ? available.find((item) => item.key === requested)
    : available.at(-1);
  if (!copy) throw new Error("No se encontró la copia solicitada.");
  const { Body } = await storageClient().send(
    new GetObjectCommand({ Bucket, Key: copy.key }),
  );
  console.error(`Leyendo ${copy.key}.`);
  await pipeline(Body as Readable, process.stdout);
}

const [action, key] = process.argv.slice(2);
try {
  if (action === "save") await save();
  else if (action === "list")
    for (const copy of await copies()) console.log(copy.key);
  else if (action === "read") await read(key);
  else throw new Error("Usa: save, list o read [copia].");
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "No fue posible usar las copias.",
  );
  process.exitCode = 1;
}
