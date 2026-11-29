import { NextResponse } from "next/server";
import { redeemInvitation } from "../../../modules/authentication/service";
import { AppError } from "../../../shared/errors";
import { failure, mutationBody, sourceAddress } from "../../../shared/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    if (body.purpose !== "activation" && body.purpose !== "recovery")
      throw new AppError("Tipo de invitación inválido.");
    await redeemInvitation(
      {
        token: body.token,
        purpose: body.purpose,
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
