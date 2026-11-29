import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "../../../../modules/authentication/session";
import { eventDetails } from "../../../../modules/competitions/service";
import { periodLabel } from "../../../../modules/competitions/rules";
import { EventSummary } from "../../../../components/event-summary";
import { AppError } from "../../../../shared/errors";

import { PhotoSubmissions } from "../../../../components/photo-submissions";
import { listSubmissions } from "../../../../modules/competitions/submissions";
import { storageConfigured } from "../../../../modules/media/storage";

export const dynamic = "force-dynamic";
export default async function MemberEvent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor(`/eventos/${id}`);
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
      <p className="eyebrow">{periodLabel(event.year, event.month)}</p>
      <h1>{event.title ?? "Evento sin título"}</h1>
      <EventSummary event={event} />
      {actor.memberId && (
        <PhotoSubmissions
          event={event}
          initial={await listSubmissions(actor, id)}
          memberId={actor.memberId}
          memberDivision={actor.division ?? undefined}
          enabled={storageConfigured()}
        />
      )}
    </>
  );
}
