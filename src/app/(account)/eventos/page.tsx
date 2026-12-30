import { requireSession } from "../../../modules/authentication/session";
import { listEvents } from "../../../modules/competitions/service";
import { listOwnEntries } from "../../../modules/competitions/submissions";
import { MemberEventList } from "../../../components/member-event-list";

export const dynamic = "force-dynamic";
export default async function MemberEvents() {
  const { claims, actor } = await requireSession("/eventos");
  const [events, entries] = await Promise.all([
    listEvents(claims),
    listOwnEntries(claims),
  ]);
  return (
    <MemberEventList
      events={events}
      entries={entries}
      memberId={actor.memberId}
      division={actor.division}
    />
  );
}
