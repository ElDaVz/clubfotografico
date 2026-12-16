import { notFound } from "next/navigation";
import { requireActor } from "../../../../modules/authentication/session";
import { eventDetails } from "../../../../modules/competitions/service";
import { EncounterDetail } from "../../../../components/encounter-detail";
import styles from "../../../(public)/agenda/agenda.module.css";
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
    <EncounterDetail
      event={event}
      backHref="/eventos"
      backLabel="Volver a encuentros"
      action={
        actor.memberId ? (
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
      {actor.memberId && (
        <PhotoSubmissions
          event={event}
          initial={await listSubmissions(actor, id)}
          memberId={actor.memberId}
          memberDivision={actor.division ?? undefined}
          enabled={storageConfigured()}
        />
      )}
    </EncounterDetail>
  );
}
