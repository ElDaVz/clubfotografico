"use client";

import { useState, type ReactNode } from "react";
import type { EventView } from "../modules/competitions/service";
import type { listSubmissions } from "../modules/competitions/submissions";
import { formatStart } from "../modules/competitions/rules";
import { PhotoSubmissions } from "./photo-submissions";
import { ActionIcon } from "./action-icon";
import styles from "./admin-events.module.css";

type Rows = Awaited<ReturnType<typeof listSubmissions>>;
export function AdminEventCollection({
  event,
  initial,
  owners,
  enabled,
  children,
}: {
  event: EventView;
  initial: Rows;
  owners: { id: string; name: string; division: string; active: boolean }[];
  enabled: boolean;
  children: ReactNode;
}) {
  const [photos, setPhotos] = useState(initial);
  const accepted = photos.filter((photo) => photo.mediaId);
  return (
    <>
      <section className={styles.metrics} aria-label="Resumen del evento">
        {(
          [
            [
              "clock",
              new Intl.DateTimeFormat("es-GT", {
                timeZone: "America/Guatemala",
                day: "numeric",
                month: "short",
                year: "numeric",
              }).format(new Date(event.startsAt)),
              "Cierre",
            ],
            ["camera", accepted.length, "Fotografías inscritas"],
            [
              "users",
              new Set(accepted.map((photo) => photo.memberId)).size,
              "Socios con fotografías",
            ],
            ["list", 4, "Máx. por socio"],
          ] as const
        ).map(([icon, value, label]) => (
          <div className={`${styles.card} ${styles.metric}`} key={label}>
            <span className={styles.tile}>
              <ActionIcon name={icon} />
            </span>
            <div>
              <strong
                title={
                  label === "Cierre" ? formatStart(event.startsAt) : undefined
                }
              >
                {value}
              </strong>
              <p>{label}</p>
            </div>
          </div>
        ))}
      </section>
      {children}
      {event.announcedAt && event.kind !== "annual" && (
        <PhotoSubmissions
          event={event}
          initial={initial}
          owners={owners}
          enabled={enabled}
          administration
          onSnapshot={setPhotos}
        />
      )}
    </>
  );
}
