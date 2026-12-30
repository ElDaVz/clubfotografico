import { Readable } from "node:stream";
import { openFile, openLight } from "../media/storage";

/**
 * Browsers may keep a published photograph, but ask before every reuse: a
 * replaced publication stops showing immediately and repeats weigh nothing.
 * Stored files never change, so their identity is a sufficient ETag.
 */
export async function publishedPhotoResponse(
  request: Request,
  mediaId: string,
  extra: Record<string, string> = {},
) {
  const light = new URL(request.url).searchParams.get("vista") === "ligera";
  const headers = {
    ...extra,
    "Cache-Control": "private, no-cache",
    ETag: `"${mediaId}${light ? "-ligera" : ""}"`,
  };
  if (request.headers.get("if-none-match") === headers.ETag)
    return new Response(null, { status: 304, headers });
  const { body, bytes } = await (light
    ? openLight(mediaId)
    : openFile(mediaId, true));
  return new Response(Readable.toWeb(body) as ReadableStream, {
    headers: {
      ...headers,
      "Content-Type": "image/jpeg",
      "Content-Length": String(bytes),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
