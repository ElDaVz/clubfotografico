"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EventView } from "../modules/competitions/service";
import { post } from "./api";

export function OfficialEventControl({
  event,
  current,
}: {
  event: EventView;
  current?: EventView;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (event.official)
    return (
      <p className="eyebrow">Oficial del mes · Cuenta para la liga y premios</p>
    );
  return (
    <details className="panel">
      <summary>Este evento no suma a la liga</summary>
      <p>
        {current
          ? `La competencia oficial es «${current.title}».`
          : "No hay competencia oficial seleccionada."}{" "}
        No se permite cambiar la selección después de iniciar el juzgamiento.
      </p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            await post("/api/admin/eventos", {
              action: "official",
              id: event.id,
              revision: event.revision,
              reviewedOfficialId: current?.id,
              reviewedOfficialRevision: current?.revision,
            });
            router.refresh();
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "No fue posible cambiar la selección.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          <input type="checkbox" required disabled={busy} /> Confirmo que este
          evento será la competencia oficial del mes.
        </label>
        <button disabled={busy}>
          {busy ? "Guardando…" : "Seleccionar como oficial"}
        </button>
        <p role="alert">{error}</p>
      </form>
    </details>
  );
}
