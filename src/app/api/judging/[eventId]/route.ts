import { NextResponse } from "next/server";
import { readJudging } from "../../../../modules/judging/service";
import { viewerFor, privateHeaders } from "../../../../modules/judging/http";
import { failure } from "../../../../shared/http";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  try {
    return NextResponse.json(
      await readJudging((await params).eventId, await viewerFor(request)),
      { headers: privateHeaders },
    );
  } catch (error) {
    return failure(error);
  }
}
