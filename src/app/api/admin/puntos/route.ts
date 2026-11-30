import { NextResponse } from "next/server";
import { currentActor } from "../../../../modules/authentication/session";
import {
  adjustPoints,
  incorporateHistory,
  reviewHistory,
} from "../../../../modules/standings/service";
import { AppError } from "../../../../shared/errors";
import { failure, mutationBody } from "../../../../shared/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("Acceso exclusivo de administración.", 403);
    return NextResponse.json(
      await reviewHistory(
        actor,
        new URL(request.url).searchParams.get("eventId"),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("Acceso exclusivo de administración.", 403);
    let result;
    if (body.action === "incorporate")
      result = await incorporateHistory(actor, {
        eventId: body.eventId,
        revision: body.revision,
      });
    else if (body.action === "adjust" || body.action === "reverse")
      result = await adjustPoints(actor, {
        photoId: body.photoId,
        operationId: body.operationId,
        revision: body.revision,
        delta: body.delta,
        reason: body.reason,
        reversesId: body.action === "reverse" ? body.reversesId : undefined,
      });
    else throw new AppError("Acción inválida.");
    return NextResponse.json(
      { result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
