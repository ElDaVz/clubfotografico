import { redirect } from "next/navigation";
import { currentJudge, judgeEventId } from "../../modules/judging/access";
import { JudgeConsole } from "../../components/judge-console";
export const dynamic = "force-dynamic";
export default async function JudgePage() {
  const claims = await currentJudge();
  if (!claims) redirect("/ingresar");
  const id = await judgeEventId(claims).catch(() => null);
  if (!id) redirect("/ingresar");
  return <JudgeConsole eventId={id} />;
}
