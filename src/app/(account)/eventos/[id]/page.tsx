import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "../../../../modules/authentication/session";
import { eventDetails } from "../../../../modules/competitions/service";
import { periodLabel } from "../../../../modules/competitions/rules";
import { EventSummary } from "../../../../components/event-summary";
import { AppError } from "../../../../shared/errors";

export const dynamic = "force-dynamic";
export default async function MemberEvent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  const { id } = await params;
  const event = await eventDetails(actor, id).catch((error) => {
    if (
      error instanceof AppError &&
      (error.status === 404 || error.status === 400)
    )
      notFound();
    throw error;
  });
  return (
    <>
      <Link href="/eventos">Volver al calendario</Link>
      <h1>Competencia de {periodLabel(event.year, event.month)}</h1>
      <EventSummary event={event} />
    </>
  );
}
