import { Readable } from "node:stream";
import { currentActor } from "../../../../../../../modules/authentication/session";
import { galleryArchive } from "../../../../../../../modules/publishing/archive";
import { AppError } from "../../../../../../../shared/errors";
import { failure } from "../../../../../../../shared/http";
import { zipStream } from "../../../../../../../shared/zip";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await currentActor();
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    const archive = await galleryArchive(actor, (await params).id);
    const body = Readable.toWeb(
      Readable.from(zipStream(archive.plan), { objectMode: false }),
    ) as ReadableStream;
    return new Response(body, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(archive.plan.totalBytes),
        "Content-Disposition": `attachment; filename="${archive.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return failure(error);
  }
}
