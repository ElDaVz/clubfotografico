import { Readable } from "node:stream";
import { annualPhotoFile } from "../../../../../../../modules/publishing/annual";
import { openFile } from "../../../../../../../modules/media/storage";
import { failure } from "../../../../../../../shared/http";

export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; entryId: string }> },
) {
  try {
    const { id, entryId } = await params;
    const mediaId = await annualPhotoFile(id, entryId);
    const { body, bytes } = await openFile(mediaId, true);
    return new Response(Readable.toWeb(body) as ReadableStream, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": 'inline; filename="ganadora-anual.jpg"',
      },
    });
  } catch (error) {
    return failure(error);
  }
}
