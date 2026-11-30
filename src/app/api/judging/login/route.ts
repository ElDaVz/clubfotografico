import { NextResponse } from "next/server";
import { judgeLogin, JUDGE_COOKIE } from "../../../../modules/judging/access";
import { mutationBody, failure, sourceAddress } from "../../../../shared/http";
export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    const token = await judgeLogin(body, sourceAddress(request.headers));
    const response = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(JUDGE_COOKIE, token, {
      httpOnly: true,
      secure:
        process.env.NODE_ENV === "production" &&
        new URL(process.env.NEXTAUTH_URL!).protocol === "https:",
      sameSite: "strict",
      path: "/",
      maxAge: 86400,
    });
    return response;
  } catch (error) {
    return failure(error);
  }
}
