"use client";

import type { EventView } from "../modules/competitions/service";
import { useState } from "react";
import { EventDialog } from "./event-dialog";
import { EventForm } from "./event-form";

export function CreateEventDialog({
  defaultYear,
  defaultMonth,
  knownEvents,
}: {
  defaultYear: number;
  defaultMonth: number;
  knownEvents: EventView[];
}) {
  const [busy, setBusy] = useState(false);
  return (
    <EventDialog
      id="crear-evento"
      title="Crear evento"
      triggerLabel="Crear evento"
      busy={busy}
      openFromHash
    >
      <EventForm
        knownEvents={knownEvents}
        defaultYear={defaultYear}
        defaultMonth={defaultMonth}
        onBusyChange={setBusy}
      />
    </EventDialog>
  );
}
