import { NextResponse } from "next/server";
import { judgeCookieName } from "../../../../modules/judging/access";
import { mutationBody, failure } from "../../../../shared/http";
export async function POST(request: Request) {
  try {
    await mutationBody(request);
    const response = NextResponse.json({ ok: true });
    response.cookies.delete(
      judgeCookieName(request.headers.get("x-judge-assignment")),
    );
    return response;
  } catch (error) {
    return failure(error);
  }
}
