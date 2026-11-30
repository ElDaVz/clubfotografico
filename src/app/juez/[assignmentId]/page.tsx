import { redirect } from "next/navigation";
import { currentJudge, judgeEventId } from "../../../modules/judging/access";
import { JudgeConsole } from "../../../components/judge-console";
export const dynamic = "force-dynamic";
export default async function JudgePage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await params;
  const claims = await currentJudge(assignmentId);
  if (!claims) redirect("/ingresar");
  const eventId = await judgeEventId(claims).catch(() => null);
  if (!eventId) redirect("/ingresar");
  return <JudgeConsole eventId={eventId} assignmentId={claims.id} />;
}
