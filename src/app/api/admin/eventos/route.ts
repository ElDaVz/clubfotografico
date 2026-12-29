import { reserveBanner } from "../../../../modules/competitions/banners";
import { annualReadiness } from "../../../../modules/awards/annual";
import { database } from "../../../../shared/db";
import { NextResponse } from "next/server";
import { currentActor } from "../../../../modules/authentication/session";
import {
  announceEvent,
  renameEvent,
  createEvent,
  deleteDraft,
  rescheduleEvent,
  updateDraft,
} from "../../../../modules/competitions/service";
import { AppError } from "../../../../shared/errors";
import { failure, mutationBody } from "../../../../shared/http";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("No tienes permiso para realizar esta acción.", 403);
    const url = new URL(request.url);
    const seasonYear = Number(url.searchParams.get("annualReadiness"));
    if (!Number.isInteger(seasonYear) || seasonYear < 2000 || seasonYear > 9999)
      throw new AppError("Temporada inválida.");
    const readiness = await annualReadiness(database(), seasonYear);
    return NextResponse.json(
      { readiness },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("No tienes permiso para realizar esta acción.", 403);
    let result: unknown;
    switch (body.action) {
      case "banner":
        result = await reserveBanner(actor, {
          id: body.id,
          revision: body.revision,
        });
        break;
      case "rename":
        result = await renameEvent(actor, {
          id: body.id,
          revision: body.revision,
          title: body.title,
        });
        break;
      case "create":
        result = await createEvent(actor, {
          title: body.title,
          description: body.description,
          location: body.location,
          kind: body.kind,
          seasonYear: body.seasonYear,
          jornada: body.jornada,
          year: body.year,
          month: body.month,
          startsAt: body.startsAt,
          divisions: body.divisions,
        });
        break;
      case "delete":
        result = await deleteDraft(actor, {
          id: body.id,
          revision: body.revision,
        });
        break;
      case "update":
        result = await updateDraft(actor, {
          id: body.id,
          revision: body.revision,
          title: body.title,
          description: body.description,
          location: body.location,
          kind: body.kind,
          seasonYear: body.seasonYear,
          jornada: body.jornada,
          year: body.year,
          month: body.month,
          startsAt: body.startsAt,
          divisions: body.divisions,
          reason: body.reason,
        });
        break;
      case "announce":
        result = await announceEvent(actor, {
          id: body.id,
          revision: body.revision,
        });
        break;
      case "reschedule":
        result = await rescheduleEvent(actor, {
          id: body.id,
          revision: body.revision,
          startsAt: body.startsAt,
          reason: body.reason,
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
