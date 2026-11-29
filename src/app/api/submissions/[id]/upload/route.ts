import { NextResponse } from "next/server";
import { currentActor } from "../../../../../modules/authentication/session";
import { uploadSubmission } from "../../../../../modules/competitions/submissions";
import { AppError } from "../../../../../shared/errors";
import { failure } from "../../../../../shared/http";
export const runtime = "nodejs";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const configured = process.env.NEXTAUTH_URL;
    if (
      !configured ||
      request.headers.get("origin") !== new URL(configured).origin
    )
      throw new AppError("Origen no permitido.", 403);
    if (request.headers.get("content-type") !== "image/jpeg")
      throw new AppError("Selecciona un archivo JPEG.", 415);
    const actor = await currentActor();
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    if (!request.body) throw new AppError("Archivo vacío.");
    await uploadSubmission(
      actor,
      (await params).id,
      request.body,
      request.headers.get("x-upload-size"),
    );
    return NextResponse.json(
      { result: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
