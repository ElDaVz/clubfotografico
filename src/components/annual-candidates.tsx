import type { AnnualCandidate } from "../modules/awards/annual";
import { annualCompetitionLabels } from "../modules/awards/annual";
import { categoryLabels } from "../modules/competitions/rules";
import styles from "./admin-events.module.css";

const order = ["master_shot", "annual_color", "annual_bw"] as const;

export function AnnualCandidates({
  candidates,
  title,
  emptyMessage,
  showMember = false,
}: {
  candidates: AnnualCandidate[];
  title: string;
  emptyMessage: string;
  showMember?: boolean;
}) {
  return (
    <section className={styles.card} aria-label={title}>
      <div className={styles.toolbar}>
        <h2>{title}</h2>
        <span className={styles.badge}>
          {candidates.length}{" "}
          {candidates.length === 1 ? "fotografía" : "fotografías"}
        </span>
      </div>
      <p className="muted">
        Las fotografías provienen automáticamente de los resultados finalizados
        de la temporada. No se admiten cargas manuales.
      </p>
      {!candidates.length ? (
        <p className="muted">{emptyMessage}</p>
      ) : (
        <div className="stack">
          {order.map((competition) => {
            const group = candidates.filter(
              (item) => item.competition === competition,
            );
            return (
              <section
                key={competition}
                aria-label={annualCompetitionLabels[competition]}
              >
                <h3>
                  {annualCompetitionLabels[competition]} ({group.length})
                </h3>
                {group.length ? (
                  <div className={styles.themes}>
                    {group.map((photo) => (
                      <article
                        key={`${competition}-${photo.entryId}`}
                        className={styles.card}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/submissions/${photo.mediaId}/file`}
                          alt={photo.title || "Fotografía clasificada"}
                          style={{
                            width: "100%",
                            aspectRatio: "4 / 3",
                            objectFit: "cover",
                            borderRadius: "var(--radius-sm)",
                          }}
                        />
                        <span className={styles.badge}>
                          Jornada {photo.jornada} · {photo.division} ·{" "}
                          {photo.place}.º
                        </span>
                        <strong>{photo.title || "Sin título"}</strong>
                        <p className="muted">
                          {showMember ? `${photo.memberName} · ` : ""}
                          {categoryLabels[photo.category]}
                          {photo.monthlyWinner ? " · Foto del mes" : ""}
                        </p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="muted">
                    Sin fotografías clasificadas en esta categoría.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
