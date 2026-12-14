"use client";
import { useState } from "react";
import styles from "./standings.module.css";
type PointValues = {
  participation: number;
  placement: number;
  monthlyBonus: number;
  adjustments: number;
  total: number;
};
export function PhotoPreview({
  photo,
}: {
  photo: { title: string; previewUrl: string | null };
}) {
  const [failed, setFailed] = useState(false);
  return photo.previewUrl && !failed ? (
    // Authenticated private preview; never send the original through a public optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={styles.preview}
      src={photo.previewUrl}
      alt={`Miniatura de ${photo.title}`}
      width={56}
      height={56}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <span
      className={styles.previewFallback}
      aria-label={`Miniatura no disponible de ${photo.title}`}
    >
      —
    </span>
  );
}
export function PointComposition({
  value,
}: {
  value: Pick<
    PointValues,
    "participation" | "placement" | "monthlyBonus" | "adjustments" | "total"
  >;
}) {
  return (
    <div className={styles.composition} aria-label="Composición del total">
      {[
        ["Participación", value.participation],
        ["Premios", value.placement],
        ["Foto del mes", value.monthlyBonus],
        ["Ajustes", value.adjustments],
        ["Total", value.total],
      ].map(([label, points]) => (
        <div key={label}>
          <strong>{points}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
