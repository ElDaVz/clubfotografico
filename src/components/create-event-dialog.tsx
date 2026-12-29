"use client";

import { useState } from "react";
import { EventDialog } from "./event-dialog";
import { ActionIcon } from "./action-icon";
import { EventForm } from "./event-form";

export function CreateEventDialog({
  seasonYear,
  jornada,
  kind = "league",
  defaultDate,
  id,
  label,
  triggerClassName,
}: {
  seasonYear?: number;
  jornada?: number;
  kind?: "league" | "independent" | "annual";
  defaultDate: string;
  id: string;
  label: string;
  triggerClassName?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <EventDialog
      id={id}
      title={
        kind === "league"
          ? `Preparar jornada ${jornada} · Liga ${seasonYear}`
          : kind === "annual"
            ? `Preparar jornada anual · Liga ${seasonYear}`
            : "Crear encuentro independiente"
      }
      triggerLabel={label}
      triggerIcon={<ActionIcon name="plus" />}
      triggerClassName={triggerClassName}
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
