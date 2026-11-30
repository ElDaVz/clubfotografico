import { NextResponse } from "next/server";
import { confirmVote } from "../../../../../modules/judging/service";
import { currentJudge } from "../../../../../modules/judging/access";
import { AppError } from "../../../../../shared/errors";
import { mutationBody, failure } from "../../../../../shared/http";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  try {
    const body = await mutationBody(request);
    const judge = await currentJudge(request.headers.get("x-judge-assignment"));
    if (!judge) throw new AppError("Ingresa como juez.", 401);
    return NextResponse.json(
      await confirmVote(judge, (await params).eventId, body),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
