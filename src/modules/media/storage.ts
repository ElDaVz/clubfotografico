import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";
import { AppError } from "../../shared/errors";
import { mediaDiagnostic } from "./diagnostics";
import { MAX_BYTES } from "./rules";

export function storageConfigured() {
  return [
    "S3_ENDPOINT",
    "S3_REGION",
    "S3_BUCKET",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
  ].every((key) => Boolean(process.env[key]));
}
let cached: { configuration: string; client: S3Client } | undefined;
export function storageClient() {
  if (!storageConfigured())
    throw new AppError(
      "El almacenamiento de fotografías todavía no está configurado.",
      503,
    );
  const configuration = JSON.stringify([
    process.env.S3_ENDPOINT,
    process.env.S3_REGION,
    process.env.S3_ACCESS_KEY_ID,
    process.env.S3_SECRET_ACCESS_KEY,
  ]);
  if (cached?.configuration === configuration) return cached.client;
  cached?.client.destroy();
  const client = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    maxAttempts: 2,
  });
  cached = { configuration, client };
  return client;
}
/** true is the 2,048 px preview; "light" is the smaller copy shown in pages. */
export type FileVersion = boolean | "judging" | "light";
export function objectKey(id: string, preview: FileVersion = false) {
  return `private/${id}/${typeof preview === "string" ? preview : preview ? "preview" : "original"}.jpg`;
}
export async function putFile(
  id: string,
  body: Readable | Buffer,
  size: number,
  preview: FileVersion = false,
  signal?: AbortSignal,
) {
  await storageClient().send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: objectKey(id, preview),
      Body: body,
      ContentLength: size,
      ContentType: "image/jpeg",
    }),
    {
      abortSignal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(120_000)])
        : AbortSignal.timeout(120_000),
    },
  );
}
function readFailure(error: unknown): never {
  if (error instanceof AppError) throw error;
  const diagnostic = mediaDiagnostic(error);
  console.error(`Media read: ${diagnostic.category} [${diagnostic.code}].`);
  if (["NoSuchKey", "NotFound"].includes(diagnostic.code))
    throw new AppError("El archivo de la fotografía no está disponible.", 404);
  throw new AppError(
    "El almacenamiento de fotografías no está disponible. Intenta más tarde.",
    503,
  );
}
export async function openFile(id: string, preview: FileVersion = false) {
  const response = await storageClient()
    .send(
      new GetObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: objectKey(id, preview),
      }),
      { abortSignal: AbortSignal.timeout(30_000) },
    )
    .catch(readFailure);
  if (
    !response.Body ||
    (response.ContentLength ?? 100_000_001) >
      (preview === "judging" ? 100_000_000 : MAX_BYTES)
  )
    throw new Error("Invalid storage object size");
  return { body: response.Body as Readable, bytes: response.ContentLength! };
}
/** Photographs processed before light copies existed fall back to the preview. */
export async function openLight(id: string) {
  try {
    return await openFile(id, "light");
  } catch (error) {
    if (error instanceof AppError && error.status === 404)
      return openFile(id, true);
    throw error;
  }
}
export async function headFile(id: string, preview: FileVersion = false) {
  const response = await storageClient()
    .send(
      new HeadObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: objectKey(id, preview),
      }),
      { abortSignal: AbortSignal.timeout(30_000) },
    )
    .catch(readFailure);
  const bytes = response.ContentLength;
  if (!bytes || bytes > (preview === "judging" ? 100_000_000 : MAX_BYTES))
    throw new Error("Invalid storage object size");
  return bytes;
}
export async function getFile(id: string, preview: FileVersion = false) {
  const { body } = await openFile(id, preview);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("Storage object exceeds limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export async function deleteFiles(
  id: string,
  versions: readonly FileVersion[] = [false, true, "judging", "light"],
) {
  for (const preview of versions)
    await storageClient().send(
      new DeleteObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: objectKey(id, preview),
      }),
      { abortSignal: AbortSignal.timeout(30_000) },
    );
}
