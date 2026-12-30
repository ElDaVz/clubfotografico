import { publishedPhotoResponse } from "../../../../../../modules/publishing/photo-response";
import { publicPhotoFile } from "../../../../../../modules/publishing/service";
import { failure } from "../../../../../../shared/http";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; entryId: string }> },
) {
  try {
    const { id, entryId } = await params;
    return await publishedPhotoResponse(
      request,
      await publicPhotoFile(id, entryId),
    );
  } catch (error) {
    return failure(error);
  }
}
