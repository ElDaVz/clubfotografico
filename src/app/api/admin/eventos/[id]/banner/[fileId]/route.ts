import { NextResponse } from "next/server";
import { currentActor } from "../../../../../../../modules/authentication/session";
import { uploadBanner } from "../../../../../../../modules/competitions/banners";
import { AppError } from "../../../../../../../shared/errors";
import { failure } from "../../../../../../../shared/http";
export const runtime = "nodejs";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  try {
    if (
      !process.env.NEXTAUTH_URL ||
      request.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL).origin
    )
      throw new AppError("Origen no permitido.", 403);
    if (request.headers.get("content-type") !== "image/jpeg")
      throw new AppError("Selecciona un JPEG.", 415);
    const actor = await currentActor();
    if (actor?.role !== "admin") throw new AppError("Acceso denegado.", 403);
    if (!request.body) throw new AppError("Archivo vacío.");
    const { id, fileId } = await params;
    await uploadBanner(
      actor,
      id,
      fileId,
      request.body,
      request.headers.get("x-upload-size"),
    );
    return NextResponse.json({ result: null });
  } catch (error) {
    return failure(error);
  }
}
