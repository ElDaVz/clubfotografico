import { currentActor } from "../../../../../modules/authentication/session";
import { authorizePhoto } from "../../../../../modules/competitions/submissions";
import { Readable } from "node:stream";
import { openFile } from "../../../../../modules/media/storage";
import { AppError } from "../../../../../shared/errors";
import { failure } from "../../../../../shared/http";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await currentActor();
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    const { id } = await params;
    await authorizePhoto(actor, id);
    const original = new URL(request.url).searchParams.get("original") === "1";
    const { body, bytes } = await openFile(id, !original);
    return new Response(Readable.toWeb(body) as ReadableStream, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `${original ? "attachment" : "inline"}; filename="fotografia.jpg"`,
      },
    });
  } catch (error) {
    return failure(error);
  }
}
