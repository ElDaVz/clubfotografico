"use client";

import { useState } from "react";
import { EventDialog } from "./event-dialog";
import { EventForm } from "./event-form";

export function CreateEventDialog({
  seasonYear,
  jornada,
  kind = "league",
  defaultDate,
  id,
  label,
}: {
  seasonYear?: number;
  jornada?: number;
  kind?: "league" | "independent";
  defaultDate: string;
  id: string;
  label: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <EventDialog
      id={id}
      title={
        kind === "league"
          ? `Preparar jornada ${jornada} · Liga ${seasonYear}`
          : "Crear encuentro independiente"
      }
      triggerLabel={label}
      busy={busy}
      openFromHash
    >
      {() => (
        <EventForm
          seasonYear={seasonYear}
          jornada={jornada}
          kind={kind}
          defaultDate={defaultDate}
          onBusyChange={setBusy}
        />
      )}
    </EventDialog>
  );
}
