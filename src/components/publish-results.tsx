"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionIcon } from "./action-icon";
import styles from "./publication-review.module.css";
export function PublishResults({
  eventId,
  token,
  published,
}: {
  eventId: string;
  token: string;
  published: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const router = useRouter();
  return (
    <div className={styles.publish}>
      <button
        type="button"
        disabled={busy || published || confirmed}
        aria-busy={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const response = await fetch(
              `/api/admin/eventos/${eventId}/publicacion`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token }),
                signal: AbortSignal.timeout(60_000),
              },
            );
            const body = await response.json();
            if (!response.ok) throw new Error(body.error);
            setConfirmed(true);
            router.refresh();
          } catch (error) {
            setError(
              error instanceof Error && error.name !== "TimeoutError"
                ? error.message
                : "No se pudo confirmar la publicación. Actualiza la página para comprobar su estado.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <ActionIcon name={published || confirmed ? "check" : "globe"} />
        {published || confirmed
          ? "Resultados publicados"
          : busy
            ? "Publicando…"
            : "Publicar resultados"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
