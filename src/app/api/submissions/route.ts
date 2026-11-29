import { NextResponse } from "next/server";
import { currentActor } from "../../../modules/authentication/session";
import {
  editSubmission,
  listSubmissions,
  reserveSubmission,
  withdrawSubmission,
} from "../../../modules/competitions/submissions";
import { AppError } from "../../../shared/errors";
import { failure, mutationBody } from "../../../shared/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const actor = await currentActor();
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    const url = new URL(request.url);
    const result = await listSubmissions(
      actor,
      url.searchParams.get("event"),
      url.searchParams.get("member") ?? undefined,
    );
    return NextResponse.json(
      { result },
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
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    let result: unknown;
    if (body.action === "reserve")
      result = await reserveSubmission(actor, {
        eventId: body.eventId,
        memberId: body.memberId,
        slot: body.slot,
        revision: body.revision,
        title: body.title,
        technical: body.technical,
      });
    else if (body.action === "edit")
      result = await editSubmission(actor, {
        id: body.id,
        revision: body.revision,
        title: body.title,
        technical: body.technical,
      });
    else if (body.action === "withdraw")
      result = await withdrawSubmission(actor, {
        id: body.id,
        revision: body.revision,
      });
    else throw new AppError("Acción inválida.");
    return NextResponse.json(
      { result: result ?? null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
