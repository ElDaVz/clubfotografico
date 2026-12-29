import { notFound } from "next/navigation";
import { requireActor } from "../../../../modules/authentication/session";
import { eventDetails } from "../../../../modules/competitions/service";
import { EncounterDetail } from "../../../../components/encounter-detail";
import styles from "../../../(public)/agenda/agenda.module.css";
import { AppError } from "../../../../shared/errors";

import { PhotoSubmissions } from "../../../../components/photo-submissions";
import { AnnualCandidates } from "../../../../components/annual-candidates";
import { listMemberAnnualEntries } from "../../../../modules/awards/annual";
import { database } from "../../../../shared/db";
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
  const isAnnual = event.kind === "annual";
  const annualPhotos =
    isAnnual && actor.memberId
      ? await listMemberAnnualEntries(
          database(),
          event.seasonYear ?? event.year,
          actor.memberId,
        )
      : [];
  return (
    <EncounterDetail
      event={event}
      backHref="/eventos"
      backLabel="Volver a encuentros"
      action={
        !isAnnual && actor.memberId ? (
          // Native fragment anchor: the photo dialog opens from hashchange.
          <a
            className={styles.primaryAction}
            href={`#fotografias-${actor.memberId}`}
          >
            {event.status === "closed" ? "Ver mis fotos" : "Subir fotografías"}
          </a>
        ) : undefined
      }
    >
      <div id="fotografias" />
      {isAnnual ? (
        <AnnualCandidates
          candidates={annualPhotos}
          title="Tus fotografías clasificadas"
          emptyMessage="Ninguna de tus fotografías clasificó a la jornada anual de esta temporada."
        />
      ) : (
        actor.memberId && (
          <PhotoSubmissions
            event={event}
            initial={await listSubmissions(actor, id)}
            memberId={actor.memberId}
            memberDivision={actor.division ?? undefined}
            enabled={storageConfigured()}
          />
        )
      )}
    </EncounterDetail>
  );
}
