import { currentActor } from "../authentication/session";
import { currentJudge } from "./access";
import { AppError } from "../../shared/errors";
import type { Viewer } from "./service";
export async function viewerFor(request: Request): Promise<Viewer> {
  const code = request.headers.get("x-projection-code");
  if (code) {
    if (code.length > 100) throw new AppError("Código inválido.", 403);
    return { kind: "projection", code };
  }
  if (request.headers.get("x-judging-view") === "admin") {
    const actor = await currentActor();
    if (actor?.role !== "admin") throw new AppError("Sin permiso.", 403);
    return { kind: "admin", claims: actor };
  }
  const assignmentId = request.headers.get("x-judge-assignment");
  if (assignmentId) {
    const judge = await currentJudge(assignmentId);
    if (!judge)
      throw new AppError("Ingresa como este juez para continuar.", 401);
    return { kind: "judge", claims: judge };
  }
  const actor = await currentActor();
  if (actor?.role === "admin") return { kind: "admin", claims: actor };
  throw new AppError("Ingresa para continuar.", 401);
}
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
