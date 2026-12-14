import Link from "next/link";
import { requireAdmin } from "../../../../../../modules/authentication/session";
import { reviewPublication } from "../../../../../../modules/publishing/service";
import { PublishResults } from "../../../../../../components/publish-results";
import { GalleryCollection } from "../../../../../../components/gallery-collection";
import { AppError } from "../../../../../../shared/errors";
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
  if ("error" in review)
    return (
      <>
        <Link href={`/admin/eventos/${id}`}>Volver al evento</Link>
        <h1>Publicar resultados</h1>
        <p role="alert">{review.error}</p>
      </>
    );
  const { snapshot } = review;
  const winner = snapshot.photos.find((p) => p.id === snapshot.winnerId);
  return (
    <>
      <Link href={`/admin/eventos/${id}`}>Volver al evento</Link>
      <h1>Publicar resultados</h1>
      <h2>{snapshot.title}</h2>
      <p>
        Liga {snapshot.seasonYear} · Jornada {snapshot.jornada} ·{" "}
        {snapshot.photos.length} fotografías
      </p>
      <p>
        Foto del mes:{" "}
        {winner
          ? `${winner.title} — ${winner.author}`
          : "Sin Foto del mes registrada"}
      </p>
      <p>
        Se publicarán las fotografías y créditos de esta revisión en inicio y
        galería.
        {review.currentTitle && !review.published
          ? ` Reemplazará «${review.currentTitle}».`
          : ""}
      </p>
      <PublishResults
        eventId={id}
        token={review.token}
        published={review.published}
      />
      <h2>Podios</h2>
      {(["Master", "A", "B", "C"] as const).map((division) => (
        <section key={division}>
          <h3>División {division}</h3>
          <ul>
            {snapshot.photos
              .filter(
                (p) =>
                  p.division === division && p.place !== null && p.place <= 5,
              )
              .sort((a, b) => a.place! - b.place!)
              .map((p) => (
                <li key={p.id}>
                  {p.place}.º · {p.title} — {p.author}
                </li>
              ))}
          </ul>
          {!snapshot.photos.some(
            (p) => p.division === division && p.place !== null,
          ) && <p>Sin puestos registrados.</p>}
        </section>
      ))}
      <h2>Fotografías y créditos</h2>
      <GalleryCollection
        photos={snapshot.photos.map((p) => ({
          ...p,
          src: `/api/submissions/${p.mediaId}/file`,
        }))}
      />
    </>
  );
}
