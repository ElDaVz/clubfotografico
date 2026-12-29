import { NextResponse } from "next/server";
import { currentActor } from "../../../../../../modules/authentication/session";
import { closeSeason } from "../../../../../../modules/seasons/service";
import { AppError } from "../../../../../../shared/errors";
import { failure, mutationBody } from "../../../../../../shared/http";

export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ year: string }> },
) {
  try {
    const body = await mutationBody(request);
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("No tienes permiso para realizar esta acción.", 403);
    if (body.confirmed !== true)
      throw new AppError("Confirma el cierre de la temporada.");
    const result = await closeSeason(actor, {
      year: (await params).year,
      token: body.token,
      assignments: body.assignments,
      reason: body.reason,
    });
    return NextResponse.json(
      { result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
