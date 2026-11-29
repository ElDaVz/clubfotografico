"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EventView } from "../modules/competitions/service";
import { periodLabel } from "../modules/competitions/rules";
import { EventDialog } from "./event-dialog";
import { post } from "./api";
import styles from "./events.module.css";

export function DeleteEventDialog({ event }: { event: EventView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await post("/api/admin/eventos", {
        action: "delete",
        id: event.id,
        revision: event.revision,
      });
      router.push("/admin/eventos?eliminado=1");
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No fue posible eliminar el borrador.",
      );
      setBusy(false);
    }
  }
  return (
    <section
      className={`panel ${styles.deleteSection}`}
      aria-labelledby="delete-draft-title"
    >
      <h2 id="delete-draft-title">Eliminar este borrador</h2>
      <p className="muted">
        Esta acción solo está disponible mientras la competencia no haya sido
        anunciada.
      </p>
      <EventDialog
        id="eliminar-borrador"
        title="Eliminar borrador"
        triggerLabel="Eliminar borrador"
        busy={busy}
        destructive
      >
        <p>
          Vas a eliminar el borrador de{" "}
          <strong>{event.title ?? "Evento sin título"}</strong> (
          {periodLabel(event.year, event.month)}) y su configuración de las
          cuatro divisiones.
        </p>
        <p>
          La eliminación es permanente. El historial de auditoría se conservará.
        </p>
        <p role="alert">{error}</p>
        <form
          ref={form}
          onSubmit={(input) => {
            input.preventDefault();
            void remove();
          }}
        >
          <div className="toolbar">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => form.current?.closest("dialog")?.close()}
            >
              Cancelar
            </button>
            <button type="submit" className={styles.danger} disabled={busy}>
              {busy ? "Eliminando…" : "Eliminar definitivamente"}
            </button>
          </div>
        </form>
      </EventDialog>
    </section>
  );
}
