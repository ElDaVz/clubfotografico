import { NextResponse } from "next/server";
import { currentActor } from "../../../../../../../modules/authentication/session";
import { publishAnnualResults } from "../../../../../../../modules/publishing/annual";
import { AppError } from "../../../../../../../shared/errors";
import { failure, mutationBody } from "../../../../../../../shared/http";

export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const body = await mutationBody(request);
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("No tienes permiso para realizar esta acción.", 403);
    const { id } = await params;
    const result = await publishAnnualResults(actor, id, body.token);
    return NextResponse.json(
      { result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
