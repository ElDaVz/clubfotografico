import { NextResponse } from "next/server";
import { JUDGE_COOKIE } from "../../../../modules/judging/access";
import { mutationBody, failure } from "../../../../shared/http";
export async function POST(request: Request) {
  try {
    await mutationBody(request);
    const response = NextResponse.json({ ok: true });
    response.cookies.delete(JUDGE_COOKIE);
    return response;
  } catch (error) {
    return failure(error);
  }
}
