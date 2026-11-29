import { NextResponse } from "next/server";
import { currentActor } from "../../../../modules/authentication/session";
import { issueInvitation } from "../../../../modules/authentication/service";
import {
  createMember,
  changeMemberDivision,
  importMembers,
  previewImport,
  updateMember,
} from "../../../../modules/membership/service";
import { AppError, uuid } from "../../../../shared/errors";
import { failure, mutationBody } from "../../../../shared/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("No tienes permiso para realizar esta acción.", 403);
    let result: unknown;
    switch (body.action) {
      case "create":
        result = await createMember(actor, body.name);
        break;
      case "change-division":
        result = await changeMemberDivision(actor, {
          id: body.id,
          previousDivision: body.previousDivision,
          division: body.division,
          reason: body.reason,
        });
        break;
      case "update":
        result = await updateMember(actor, {
          id: body.id,
          name: body.name,
          active: body.active,
        });
        break;
      case "preview":
        result = await previewImport(actor, body.csv);
        break;
      case "import":
        if (body.confirmed !== true)
          throw new AppError("Confirma la importación.");
        result = await importMembers(actor, body.csv);
        break;
      case "invite":
        if (body.purpose !== "activation" && body.purpose !== "recovery")
          throw new AppError("Tipo de invitación inválido.");
        result = await issueInvitation(
          actor,
          uuid(body.id),
          body.purpose,
          typeof body.verification === "string" ? body.verification : undefined,
        );
        break;
      default:
        throw new AppError("Acción inválida.");
    }
    return NextResponse.json(
      { result: result ?? null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
