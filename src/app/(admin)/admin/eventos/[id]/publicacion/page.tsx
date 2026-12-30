import Link from "next/link";
import { requireAdmin } from "../../../../../../modules/authentication/session";
import {
  eventPublicationStatus,
  reviewPublication,
} from "../../../../../../modules/publishing/service";
import { reviewAnnualPublication } from "../../../../../../modules/publishing/annual";
import { eventDetails } from "../../../../../../modules/competitions/service";
import { PublishResults } from "../../../../../../components/publish-results";
import { PublishAnnualResults } from "../../../../../../components/publish-annual-results";
import { PublicationPhotos } from "../../../../../../components/publication-photos";
import { ActionIcon } from "../../../../../../components/action-icon";
import { AppError } from "../../../../../../shared/errors";
import styles from "../../../../../../components/publication-review.module.css";

export const dynamic = "force-dynamic";
export default async function PublicationReview({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireAdmin();
  const { id } = await params;
  const back = (
    <Link className={styles.back} href={`/admin/eventos/${id}`}>
      <ActionIcon name="previous" />
      Volver al evento
    </Link>
  );
  const event = await eventDetails(actor, id, true).catch((error) => {
    // The monthly review below reports missing or invalid events.
    if (error instanceof AppError) return null;
    throw error;
  });
  if (event?.kind === "annual") {
    const annualReview = await reviewAnnualPublication(actor, id).catch(
      (error) => {
        if (error instanceof AppError) return { error: error.message };
        throw error;
      },
    );
    if ("error" in annualReview)
      return (
        <div className={styles.shell}>
          {back}
          <header className={styles.heading}>
            <h1>Publicar resultados anuales</h1>
          </header>
          <section className={styles.card}>
            <p role="alert">{annualReview.error}</p>
          </section>
          <Link
            className={styles.eventLink}
            style={{ justifySelf: "start" }}
            href={`/admin/eventos/${id}/juzgamiento`}
          >
            <ActionIcon name="play" />
            Abrir modo evento
          </Link>
        </div>
      );
    return (
      <div className={styles.shell}>
        {back}
        <header className={styles.heading}>
          <div>
            <p className="eyebrow">
              Liga {annualReview.snapshot.seasonYear} · Gala anual
            </p>
            <h1>Publicar resultados anuales</h1>
          </div>
          <div className={styles.headingActions}>
            <PublishAnnualResults
              key={annualReview.token}
              eventId={id}
              token={annualReview.token}
              published={annualReview.published}
            />
          </div>
        </header>
        <p className={styles.muted}>
          Al publicar, las ganadoras se agregan a la línea de tiempo de Fotos
          del año sin reemplazar temporadas anteriores.
        </p>
        <section className={styles.podiums} aria-label="Ganadoras anuales">
          {annualReview.snapshot.winners.map((winner) => {
            const orientation =
              winner.width > winner.height
                ? "Horizontal"
                : winner.width < winner.height
                  ? "Vertical"
                  : "Cuadrada";
            const specs = [
              winner.settings.aperture,
              winner.settings.shutter,
              winner.settings.iso ? `ISO ${winner.settings.iso}` : "",
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <article className={styles.card} key={winner.competition}>
                <span className={styles.badge}>{winner.awardLabel}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/submissions/${winner.mediaId}/file`}
                  alt={winner.alt}
                  style={{
                    width: "100%",
                    aspectRatio: `${winner.width} / ${winner.height}`,
                    maxHeight: "24rem",
                    objectFit: "contain",
                    borderRadius: "0.5rem",
                    background: "#161616",
                  }}
                />
                <h2>{winner.title}</h2>
                <p>
                  {winner.author} · División {winner.division} ·{" "}
                  {winner.category === "color" ? "Color" : "Blanco y negro"}
                </p>
                <p className={styles.muted}>
                  {orientation} · {winner.width} × {winner.height} px
                  {specs ? ` · ${specs}` : ""}
                </p>
              </article>
            );
          })}
        </section>
      </div>
    );
  }
  const review = await reviewPublication(actor, id).catch((error) => {
    if (error instanceof AppError) return { error: error.message };
    throw error;
  });
  if ("error" in review)
    return (
      <div className={styles.shell}>
        {back}
        <header className={styles.heading}>
          <h1>Publicar resultados</h1>
        </header>
        <section className={styles.card}>
          <p role="alert">{review.error}</p>
        </section>
        <Link
          className={styles.eventLink}
          style={{ justifySelf: "start" }}
          href={`/admin/eventos/${id}/juzgamiento`}
        >
          <ActionIcon name="play" />
          Abrir modo evento
        </Link>
      </div>
    );
  const { snapshot } = review;
  const history = review.published
    ? null
    : await eventPublicationStatus(actor, id);
  return (
    <div className={styles.shell}>
      {back}
      <header className={styles.heading}>
        <div>
          <p className="eyebrow">
            Liga {snapshot.seasonYear} · Jornada {snapshot.jornada}
          </p>
          <h1>Publicar resultados</h1>
        </div>
        <div className={styles.headingActions}>
          <PublishResults
            key={review.token}
            eventId={id}
            token={review.token}
            published={review.published}
          />
          <div className={styles.downloadAction}>
            <a
              className={styles.download}
              href={`/api/admin/eventos/${id}/publicacion/fotografias`}
            >
              <ActionIcon name="download" />
              Descargar fotografías (ZIP)
            </a>
            <p className={styles.muted}>
              Podio en archivos originales; galería en 2048 px.
            </p>
          </div>
        </div>
      </header>
      {review.currentTitle && !review.published && (
        <p className={styles.muted}>
          Al publicar, esta jornada reemplazará «{review.currentTitle}» en
          inicio y galería.
        </p>
      )}
      <PublicationPhotos
        key={id}
        photos={snapshot.photos.map((photo) => ({
          ...photo,
          src: `/api/submissions/${photo.mediaId}/file`,
        }))}
        winnerId={snapshot.winnerId}
        title={snapshot.title}
        publicationState={
          review.published
            ? "current"
            : history?.published
              ? "previous"
              : "unpublished"
        }
      />
    </div>
  );
}
