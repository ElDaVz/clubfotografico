import { EncounterDetail } from "../../../../components/encounter-detail";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicEvents } from "../../../../modules/competitions/service";
import { AppError } from "../../../../shared/errors";
import styles from "../agenda.module.css";

export const dynamic = "force-dynamic";

export default async function PublicEvent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [event] = await publicEvents((await params).id).catch((error) => {
    if (error instanceof AppError && error.status === 400) notFound();
    throw error;
  });
  if (!event) notFound();

  return (
    <EncounterDetail
      event={event}
      backHref="/agenda"
      backLabel="Volver a la agenda"
      action={
        event.status === "announced" ? (
          <Link
            className={styles.primaryAction}
            href={`/eventos/${event.id}#fotografias`}
          >
            Participar <span aria-hidden="true">↗</span>
          </Link>
        ) : undefined
      }
    />
  );
}
