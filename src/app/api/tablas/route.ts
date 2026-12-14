import { NextResponse } from "next/server";
import { currentActor } from "../../../modules/authentication/session";
import { readMemberTable } from "../../../modules/standings/service";
import { AppError } from "../../../shared/errors";
import { failure } from "../../../shared/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const actor = await currentActor();
    if (actor?.role !== "member")
      throw new AppError("Ingresa con una membresía activa.", 403);
    return NextResponse.json(
      await readMemberTable(
        actor,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
