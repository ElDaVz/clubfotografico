import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "../../../../../../modules/authentication/session";
import { reviewSeason } from "../../../../../../modules/seasons/service";
import { formatStart } from "../../../../../../modules/competitions/rules";
import { ActionIcon } from "../../../../../../components/action-icon";
import {
  SeasonChanges,
  SeasonClose,
} from "../../../../../../components/season-close";
import { AppError } from "../../../../../../shared/errors";
import styles from "../../../../../../components/season-close.module.css";

export const dynamic = "force-dynamic";
export default async function SeasonClosing({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const actor = await requireAdmin();
  const review = await reviewSeason(actor, (await params).year).catch(
    (error) => {
      if (error instanceof AppError && error.status === 400) notFound();
      throw error;
    },
  );
  return (
    <div className={styles.shell}>
      <Link
        className={styles.back}
        href={`/admin/eventos?seasonYear=${review.year}`}
      >
        <ActionIcon name="previous" />
        Volver a la temporada
      </Link>
      <header>
        <p className="eyebrow">Liga {review.year}</p>
        <h1>Cierre de temporada</h1>
      </header>
      {review.state === "blocked" && (
        <section className={styles.card} aria-label="Pendientes para cerrar">
          <h2>Todavía no se puede cerrar</h2>
          <ul>
            {review.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </section>
      )}
      {review.state === "ready" && (
        <SeasonClose
          key={review.token}
          year={review.year}
          proposal={review.proposal}
          token={review.token}
        />
      )}
      {review.state === "closed" && (
        <section className={styles.card} aria-label="Resultado del cierre">
          <p>Temporada cerrada el {formatStart(review.closedAt)}.</p>
          {review.reason && <p>Motivo de los ajustes: {review.reason}</p>}
          <SeasonChanges rows={review.rows} />
        </section>
      )}
    </div>
  );
}
