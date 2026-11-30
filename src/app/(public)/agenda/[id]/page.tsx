import Link from "next/link";
import { notFound } from "next/navigation";
import { publicEvents } from "../../../../modules/competitions/service";
import { formatStart } from "../../../../modules/competitions/rules";
import { AppError } from "../../../../shared/errors";
import styles from "../../../../components/events.module.css";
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
    <article className="container stack">
      <Link href="/agenda">Volver a la agenda</Link>
      <p className="eyebrow">
        {event.official
          ? "Competencia oficial de liga"
          : "Encuentro fotográfico"}
      </p>
      <h1>{event.title}</h1>
      {event.bannerId && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={styles.banner}
          src={`/api/events/${event.id}/banner`}
          alt={`Banner de ${event.title}`}
        />
      )}
      <p>
        <time dateTime={event.startsAt}>{formatStart(event.startsAt)}</time> ·
        Guatemala
      </p>
      {event.description && (
        <p style={{ whiteSpace: "pre-wrap" }}>{event.description}</p>
      )}
      {event.location && <p>Lugar o enlace: {event.location}</p>}
      <Link href="/ingresar">Ingresar como socio</Link>
    </article>
  );
}
