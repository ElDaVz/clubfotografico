import { NextResponse } from "next/server";
import {
  cancelAdministratorInvitation,
  inviteAdministrator,
  issueAdministratorRecovery,
  renewAdministratorInvitation,
  setAdministratorEnabled,
  updateAdministrator,
} from "../../../../modules/authentication/administrators";
import { currentActor } from "../../../../modules/authentication/session";
import { AppError } from "../../../../shared/errors";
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
      case "invite":
        result = await inviteAdministrator(actor, body.name);
        break;
      case "renew":
        result = await renewAdministratorInvitation(actor, body.id);
        break;
      case "cancel":
        result = await cancelAdministratorInvitation(actor, body.id);
        break;
      case "update":
        result = await updateAdministrator(actor, {
          id: body.id,
          name: body.name,
          username: body.username,
        });
        break;
      case "set-enabled":
        result = await setAdministratorEnabled(actor, {
          id: body.id,
          enabled: body.enabled,
        });
        break;
      case "recover":
        result = await issueAdministratorRecovery(actor, {
          id: body.id,
          verification: body.verification,
        });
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
