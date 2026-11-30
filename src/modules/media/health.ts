import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { sql } from "drizzle-orm";
import { database } from "../../shared/db";
import { storageClient, storageConfigured } from "./storage";
import { mediaDiagnostic } from "./diagnostics";

export async function checkMediaDependencies() {
  if (!process.env.DATABASE_URL || !storageConfigured())
    throw new Error(
      "Configuración de PostgreSQL o almacenamiento incompleta [MISSING_CONFIG].",
    );
  try {
    await database().execute(
      sql`SELECT judging_ready FROM media_files LIMIT 0`,
    );
  } catch (error) {
    const diagnostic = mediaDiagnostic(error);
    throw new Error(
      `PostgreSQL: ${diagnostic.category} [${diagnostic.code}].`,
      { cause: error },
    );
  }
  try {
    await storageClient().send(
      new HeadBucketCommand({ Bucket: process.env.S3_BUCKET }),
      {
        abortSignal: AbortSignal.timeout(5000),
      },
    );
  } catch (error) {
    const diagnostic = mediaDiagnostic(error);
    throw new Error(
      `Almacenamiento: ${diagnostic.category} [${diagnostic.code}].`,
      { cause: error },
    );
  }
}
