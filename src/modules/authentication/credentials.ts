import { createHash, randomBytes } from "node:crypto";
import { AppError } from "../../shared/errors";

export const SESSION_SECONDS = 24 * 60 * 60;

export function normalizeUsername(value: unknown) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_.-]{3,32}$/.test(value)) {
    throw new AppError(
      "El usuario debe tener entre 3 y 32 letras, números, puntos, guiones o guiones bajos.",
    );
  }
  return value.toLowerCase();
}

export function makeToken() {
  return randomBytes(32).toString("base64url");
}
export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export function validToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{43}$/.test(value);
}

export function invitationUsable(
  invitation: {
    expiresAt: Date;
    consumedAt: Date | null;
    revokedAt: Date | null;
  },
  now = new Date(),
) {
  return (
    !invitation.consumedAt &&
    !invitation.revokedAt &&
    invitation.expiresAt > now
  );
}
