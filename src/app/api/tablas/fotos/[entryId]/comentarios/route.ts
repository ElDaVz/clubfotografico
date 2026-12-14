import { NextResponse } from "next/server";
import { currentActor } from "../../../../../../modules/authentication/session";
import { readMemberComments } from "../../../../../../modules/standings/service";
import { AppError } from "../../../../../../shared/errors";
import { failure } from "../../../../../../shared/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ entryId: string }> },
) {
  try {
    const actor = await currentActor();
    if (actor?.role !== "member")
      throw new AppError("Ingresa con una membresía activa.", 403);
    return NextResponse.json(
      await readMemberComments(actor, (await params).entryId),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
