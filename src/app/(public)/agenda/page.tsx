import Link from "next/link";
import { publicEvents } from "../../../modules/competitions/service";
import { formatStart } from "../../../modules/competitions/rules";
import styles from "../../../components/events.module.css";
export const dynamic = "force-dynamic";
export default async function Agenda() {
  const events = await publicEvents();
  return (
    <div className="container stack">
      <p className="eyebrow">Club Fotográfico Quetzaltenango</p>
      <h1>Agenda del club</h1>
      {events.length ? (
        events.map((event) => (
          <article className="panel stack" key={event.id}>
            {event.bannerId && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.banner}
                src={`/api/events/${event.id}/banner`}
                alt={`Banner de ${event.title}`}
              />
            )}
            <h2>
              <Link href={`/agenda/${event.id}`}>{event.title}</Link>
            </h2>
            <p>{formatStart(event.startsAt)} · Guatemala</p>
            {event.description && <p>{event.description}</p>}
          </article>
        ))
      ) : (
        <p>Todavía no hay eventos anunciados.</p>
      )}
    </div>
  );
}
