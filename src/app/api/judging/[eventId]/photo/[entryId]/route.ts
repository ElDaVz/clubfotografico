import { Readable } from "node:stream";
import { judgingMedia } from "../../../../../../modules/judging/service";
import {
  viewerFor,
  privateHeaders,
} from "../../../../../../modules/judging/http";
import { availableJudgingCopies } from "../../../../../../modules/media/service";
import { openFile } from "../../../../../../modules/media/storage";
import { database } from "../../../../../../shared/db";
import { failure } from "../../../../../../shared/http";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ eventId: string; entryId: string }> },
) {
  try {
    const p = await params;
    const id = await judgingMedia(
      p.eventId,
      p.entryId,
      await viewerFor(request),
    );
    // Finished events keep only the preview once the judging copy expires.
    const preview =
      new URL(request.url).searchParams.get("size") === "preview" ||
      !(await availableJudgingCopies(database(), [id])).has(id);
    const { body, bytes } = await openFile(id, preview ? true : "judging");
    return new Response(Readable.toWeb(body) as ReadableStream, {
      headers: {
        ...privateHeaders,
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes),
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": 'inline; filename="fotografia.jpg"',
      },
    });
  } catch (error) {
    return failure(error);
  }
}
