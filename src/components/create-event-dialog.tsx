"use client";

import { useState } from "react";
import { EventDialog } from "./event-dialog";
import { EventForm } from "./event-form";

export function CreateEventDialog({
  defaultYear,
  defaultMonth,
}: {
  defaultYear: number;
  defaultMonth: number;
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
        defaultYear={defaultYear}
        defaultMonth={defaultMonth}
        onBusyChange={setBusy}
      />
    </EventDialog>
  );
}
