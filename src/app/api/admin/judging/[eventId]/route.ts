import { NextResponse } from "next/server";
import { currentActor } from "../../../../../modules/authentication/session";
import {
  adminAction,
  prepareJudging,
} from "../../../../../modules/judging/service";
import { AppError } from "../../../../../shared/errors";
import { failure, mutationBody } from "../../../../../shared/http";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  try {
    const body = await mutationBody(request);
    const actor = await currentActor();
    if (actor?.role !== "admin") throw new AppError("Sin permiso.", 403);
    const { eventId } = await params;
    if (body.action === "prepare") {
      await prepareJudging(actor, eventId);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json(await adminAction(actor, eventId, body), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return failure(e);
  }
}
