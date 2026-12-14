import { currentActor } from "../../../../../../modules/authentication/session";
import { publishResults } from "../../../../../../modules/publishing/service";
import { mutationBody, failure } from "../../../../../../shared/http";
import { AppError } from "../../../../../../shared/errors";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const body = await mutationBody(request);
    const actor = await currentActor();
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    await publishResults(actor, (await params).id, body.token);
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
