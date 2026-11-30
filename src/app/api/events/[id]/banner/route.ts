import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { database } from "../../../../../shared/db";
import { events } from "../../../../../modules/competitions/schema";
import { currentActor } from "../../../../../modules/authentication/session";
import { openFile } from "../../../../../modules/media/storage";
import { AppError, uuid } from "../../../../../shared/errors";
import { failure } from "../../../../../shared/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = uuid((await params).id);
    const [event] = await database()
      .select()
      .from(events)
      .where(eq(events.id, id));
    if (
      !event?.bannerId ||
      (!event.announcedAt && (await currentActor())?.role !== "admin")
    )
      throw new AppError("Banner no encontrado.", 404);
    const { body, bytes } = await openFile(event.bannerId, true);
    return new Response(Readable.toWeb(body) as ReadableStream, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": 'inline; filename="banner.jpg"',
      },
    });
  } catch (error) {
    return failure(error);
  }
}
