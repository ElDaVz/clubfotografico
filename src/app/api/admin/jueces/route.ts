import { NextResponse } from "next/server";
import { currentActor } from "../../../../modules/authentication/session";
import { listJudges, manageJudge } from "../../../../modules/judging/service";
import { AppError } from "../../../../shared/errors";
import { failure, mutationBody } from "../../../../shared/http";
async function admin() {
  const actor = await currentActor();
  if (actor?.role !== "admin") throw new AppError("Sin permiso.", 403);
  return actor;
}
export async function GET() {
  try {
    return NextResponse.json(await listJudges(await admin()), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(r: Request) {
  try {
    const body = await mutationBody(r);
    return NextResponse.json({
      result: await manageJudge(await admin(), body),
    });
  } catch (e) {
    return failure(e);
  }
}
