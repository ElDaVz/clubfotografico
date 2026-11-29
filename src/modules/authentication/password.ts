import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { AppError } from "../../shared/errors";

const N = 131072;
const R = 8;
const P = 1;

export function validatePassword(
  password: unknown,
): asserts password is string {
  if (
    typeof password !== "string" ||
    [...password].length < 15 ||
    [...password].length > 128
  ) {
    throw new AppError("La contraseña debe tener entre 15 y 128 caracteres.");
  }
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
  validatePassword(password);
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
