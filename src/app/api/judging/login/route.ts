import { NextResponse } from "next/server";
import {
  judgeLogin,
  judgeCookieName,
  LEGACY_JUDGE_COOKIE,
} from "../../../../modules/judging/access";
import { mutationBody, failure, sourceAddress } from "../../../../shared/http";
export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    const { token, assignmentId } = await judgeLogin(
      body,
      sourceAddress(request.headers),
    );
    const response = NextResponse.json(
      { assignmentId },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.delete(LEGACY_JUDGE_COOKIE);
    response.cookies.set(judgeCookieName(assignmentId), token, {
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
