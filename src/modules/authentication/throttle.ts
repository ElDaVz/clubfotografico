import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { database } from "../../shared/db";
import { AppError } from "../../shared/errors";

export async function throttle(
  scope: string,
  identifier: string,
  maximum: number,
) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("NEXTAUTH_SECRET must contain at least 32 characters");
  const key = createHmac("sha256", secret)
    .update(`${scope}:${identifier}`)
    .digest("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 15 * 60_000);
  const result = await database().execute<{ attempts: number }>(sql`
    INSERT INTO rate_limits (key, attempts, expires_at) VALUES (${key}, 1, ${expires})
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN rate_limits.expires_at <= ${now} THEN 1 ELSE rate_limits.attempts + 1 END,
      expires_at = CASE WHEN rate_limits.expires_at <= ${now} THEN ${expires} ELSE rate_limits.expires_at END
    RETURNING attempts
  `);
  await database().execute(
    sql`DELETE FROM rate_limits WHERE expires_at < ${new Date(now.getTime() - 86_400_000)}`,
  );
  if (result.rows[0].attempts > maximum)
    throw new AppError(
      "Demasiados intentos. Intenta de nuevo en 15 minutos.",
      429,
    );
}
