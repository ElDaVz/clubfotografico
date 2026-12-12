import { NextResponse } from "next/server";
import { currentActor } from "../../../../modules/authentication/session";
import { readTable } from "../../../../modules/standings/service";
import { standingsCsv } from "../../../../modules/standings/csv";
import { AppError, uuid } from "../../../../shared/errors";
import { failure } from "../../../../shared/http";
import { database } from "../../../../shared/db";
import { entryPreviewFiles } from "../../../../modules/competitions/results";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const actor = await currentActor();
    if (actor?.role !== "admin")
      throw new AppError("Acceso exclusivo de administración.", 403);
    const query = Object.fromEntries(new URL(request.url).searchParams);
    const view = await readTable(actor, query);
    if (query.export) {
      if (!["summary", "ledger"].includes(query.export))
        throw new AppError("Exportación inválida.");
      return new Response(standingsCsv(view, query.export === "ledger"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Disposition": `attachment; filename="liga-${view.filters.year}-${query.export}.csv"`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    const memberId = query.memberId ? uuid(query.memberId) : null;
    const photos = memberId
      ? view.photos.filter((photo) => photo.memberId === memberId)
      : [];
    const previews = await entryPreviewFiles(
      database(),
      photos.map((photo) => photo.id),
    );
    return NextResponse.json(
      {
        ...view,
        photos: photos.map((photo) => ({
          ...photo,
          previewUrl: previews.get(photo.id)
            ? `/api/submissions/${previews.get(photo.id)}/file`
            : null,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
