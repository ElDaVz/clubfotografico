"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "./api";
import { ActionIcon } from "./action-icon";
import styles from "./publication-review.module.css";

export function PublishAnnualResults({
  eventId,
  token,
  published,
}: {
  eventId: string;
  token: string;
  published: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function publish() {
    if (busy || published) return;
    setBusy(true);
    setError("");
    try {
      await post(`/api/admin/eventos/${eventId}/publicacion/anual`, { token });
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No fue posible publicar los resultados anuales.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.downloadAction}>
      <button
        type="button"
        className={styles.download}
        disabled={busy || published}
        onClick={() => void publish()}
      >
        <ActionIcon name={published ? "check" : "globe"} />
        {published
          ? "Publicada en Fotos del año"
          : busy
            ? "Publicando…"
            : "Publicar resultados anuales"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
