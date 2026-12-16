import Link from "next/link";
import { requireAdmin } from "../../../../../../modules/authentication/session";
import {
  eventPublicationStatus,
  reviewPublication,
} from "../../../../../../modules/publishing/service";
import { PublishResults } from "../../../../../../components/publish-results";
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
  const review = await reviewPublication(actor, id).catch((error) => {
    if (error instanceof AppError) return { error: error.message };
    throw error;
  });
  const back = (
    <Link className={styles.back} href={`/admin/eventos/${id}`}>
      <ActionIcon name="previous" />
      Volver al evento
    </Link>
  );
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
              Podio en alta resolución; galería en 2048 px.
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
