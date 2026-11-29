import { NextResponse } from "next/server";
import { AppError } from "./errors";

export function sourceAddress(headers: { get(name: string): string | null }) {
  if (process.env.TRUST_PROXY !== "true") return "direct";
  return (
    headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 100) ||
    "direct"
  );
}

export async function mutationBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const configured = process.env.NEXTAUTH_URL;
  if (!configured) throw new Error("NEXTAUTH_URL is required");
  if (request.headers.get("origin") !== new URL(configured).origin)
    throw new AppError("Origen no permitido.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError("Formato no permitido.", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("Solicitud vacía.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 65_536) {
      await reader.cancel();
      throw new AppError("La solicitud es demasiado grande.", 413);
    }
    chunks.push(value);
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new AppError("Solicitud inválida.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new AppError("Solicitud inválida.");
  return body as Record<string, unknown>;
}

export function failure(error: unknown) {
  return NextResponse.json(
    {
      error:
        error instanceof AppError
          ? error.message
          : "No fue posible completar la operación. Intenta de nuevo.",
    },
    {
      status: error instanceof AppError ? error.status : 500,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
