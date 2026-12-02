import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { demoPhotoFile } from "../../../../../shared/demo-gallery";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const file = demoPhotoFile((await params).id);
  if (!file) return new Response(null, { status: 404 });
  try {
    const bytes = await readFile(join(process.cwd(), "fixtures/gallery", file));
    return new Response(bytes, {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
