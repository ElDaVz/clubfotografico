import { requireAdmin } from "../../../../../../modules/authentication/session";
import { listJudges } from "../../../../../../modules/judging/service";
import { eventDetails } from "../../../../../../modules/competitions/service";
import { JudgingAdmin } from "../../../../../../components/judging-admin";
export default async function EventMode({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireAdmin();
  const { id } = await params;
  const event = await eventDetails(actor, id, true);
  return (
    <JudgingAdmin
      key={id}
      eventId={id}
      year={event.year}
      official={event.official}
      title={event.title ?? "Evento"}
      judges={await listJudges(actor)}
    />
  );
}
