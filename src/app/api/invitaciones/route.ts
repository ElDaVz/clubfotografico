import { NextResponse } from "next/server";
import {
  invitationPurpose,
  redeemInvitation,
} from "../../../modules/authentication/service";
import { failure, mutationBody, sourceAddress } from "../../../shared/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    await redeemInvitation(
      {
        token: body.token,
        purpose: invitationPurpose(body.purpose),
        username: body.username,
        password: body.password,
      },
      sourceAddress(request.headers),
    );
    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
