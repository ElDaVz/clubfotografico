import { Readable } from "node:stream";
import { publicPhoto } from "../../../../../../modules/publishing/service";
import { failure } from "../../../../../../shared/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; entryId: string }> },
) {
  try {
    const { id, entryId } = await params;
    const { body, bytes } = await publicPhoto(id, entryId);
    return new Response(Readable.toWeb(body) as ReadableStream, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return failure(error);
  }
}
