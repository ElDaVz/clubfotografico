"use client";

import { useRef, useState } from "react";
import type { EventView } from "../modules/competitions/service";
import { EventDialog } from "./event-dialog";
import { EventForm, EventTitleForm, RescheduleForm } from "./event-form";
import { ActionIcon } from "./action-icon";
import styles from "./admin-events.module.css";

export function AdminEventActions({
  event,
  action,
}: {
  event: EventView;
  action: "draft" | "title" | "reschedule";
}) {
  const [busy, setBusy] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const title =
    action === "draft"
      ? "Editar borrador"
      : action === "title"
        ? "Cambiar título"
        : "Reprogramar encuentro";
  const saved = () => container.current?.querySelector("dialog")?.close();
  return (
    <div ref={container}>
      <EventDialog
        id={`event-${action}`}
        title={title}
        triggerLabel={action === "title" ? "Título" : title}
        triggerIcon={
          <ActionIcon name={action === "reschedule" ? "clock" : "edit"} />
        }
        triggerClassName={styles.button}
        resetOnClose
        busy={busy}
        compact={action !== "draft"}
      >
        {() =>
          action === "draft" ? (
            <EventForm
              event={event}
              onBusyChange={setBusy}
              onAnnounced={saved}
            />
          ) : action === "title" ? (
            <EventTitleForm
              event={event}
              onBusyChange={setBusy}
              onSaved={saved}
            />
          ) : (
            <RescheduleForm
              event={event}
              onBusyChange={setBusy}
              onSaved={saved}
            />
          )
        }
      </EventDialog>
    </div>
  );
}
