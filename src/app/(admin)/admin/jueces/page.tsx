import { requireAdmin } from "../../../../modules/authentication/session";
import { listJudges } from "../../../../modules/judging/service";
import { JudgesAdmin } from "../../../../components/judges-admin";
export default async function JudgesPage() {
  const actor = await requireAdmin();
  return <JudgesAdmin judges={await listJudges(actor)} />;
}
