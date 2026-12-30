import { annualPhotoFile } from "../../../../../../../modules/publishing/annual";
import { publishedPhotoResponse } from "../../../../../../../modules/publishing/photo-response";
import { failure } from "../../../../../../../shared/http";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; entryId: string }> },
) {
  try {
    const { id, entryId } = await params;
    return await publishedPhotoResponse(
      request,
      await annualPhotoFile(id, entryId),
      { "Content-Disposition": 'inline; filename="ganadora-anual.jpg"' },
    );
  } catch (error) {
    return failure(error);
  }
}
