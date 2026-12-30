import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { AppError } from "../../shared/errors";

const N = 131072;
const R = 8;
const P = 1;

const MAX_LENGTH = 128;
/** Only rejects input too long to process; use it when checking a password. */
export function readablePassword(
  password: unknown,
): asserts password is string {
  if (typeof password !== "string" || [...password].length > MAX_LENGTH)
    throw new AppError("Usuario o contraseña incorrectos.");
}

/** Members may use a short mixed password; administrators need a long one. */
export function validatePassword(
  password: unknown,
  role: "member" | "admin",
): asserts password is string {
  const length = typeof password === "string" ? [...password].length : 0;
  if (length > MAX_LENGTH)
    throw new AppError("La contraseña admite hasta 128 caracteres.");
  if (role === "admin" && length < 15)
    throw new AppError(
      "La contraseña de administración necesita al menos 15 caracteres.",
    );
  if (
    role === "member" &&
    (length < 8 ||
      !/\d/.test(password as string) ||
      !/[^\p{L}\p{M}\p{N}\s]/u.test(password as string))
  )
    throw new AppError(
      "Usa al menos 8 caracteres, con un número y un carácter especial.",
    );
}

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N, r: R, p: P, maxmem: 256 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

export async function hashPassword(password: string) {
  readablePassword(password);
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${N}$${R}$${P}$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string | null) {
  const parts = encoded?.split("$");
  const valid =
    parts?.length === 6 &&
    parts[0] === "scrypt" &&
    parts[1] === String(N) &&
    parts[2] === String(R) &&
    parts[3] === String(P) &&
    /^[a-f0-9]{32}$/.test(parts[4]) &&
    /^[a-f0-9]{128}$/.test(parts[5]);
  // Do the expensive derivation for unknown users too.
  const salt = valid ? Buffer.from(parts![4], "hex") : Buffer.alloc(16);
  const key = await derive(password, salt);
  return Boolean(valid && timingSafeEqual(key, Buffer.from(parts![5], "hex")));
}
