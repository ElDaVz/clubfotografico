"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EventView } from "../modules/competitions/service";
import { divisions, localStart } from "../modules/competitions/rules";
import { PhotoInspection } from "./photo-inspection";
import { ActionIcon } from "./action-icon";
import { post } from "./api";
import styles from "./events.module.css";

const endpoint = "/api/admin/eventos";

export function EventForm({
  event,
  seasonYear,
  jornada,
  kind = "league",
  defaultDate,
  onBusyChange,
  onAnnounced,
}: {
  event?: EventView;
  seasonYear?: number;
  jornada?: number;
  kind?: "league" | "independent" | "annual";
  defaultDate?: string;
  onBusyChange?: (busy: boolean) => void;
  onAnnounced?: () => void;
}) {
  const identity = event
    ? {
        kind: event.kind,
        seasonYear: event.seasonYear,
        jornada: event.jornada,
      }
    : { kind, seasonYear, jornada };
  const formId = useId();
  const [banner, setBanner] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);
  const router = useRouter();
  const [date, setDate] = useState(
    event ? localStart(event.startsAt).slice(0, 10) : (defaultDate ?? ""),
  );
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [time, setTime] = useState(
    event ? localStart(event.startsAt).slice(11) : "",
  );
  const scheduleChanged = Boolean(
    event && `${date}T${time}` !== localStart(event.startsAt),
  );
  const complete =
    identity.kind === "annual" ||
    event?.divisions.every((config) => config.theme && config.category);

  async function submit(input: FormEvent<HTMLFormElement>) {
    input.preventDefault();
    if (busy) return;
    setBusy(true);
    onBusyChange?.(true);
    setMessage("");
    setError("");
    const data = new FormData(input.currentTarget);
    try {
      const response = await post<{ result: { id: string } }>(endpoint, {
        action: event ? "update" : "create",
        id: event?.id,
        revision: event?.revision,
        title: data.get("title"),
        description: data.get("description"),
        location: data.get("location"),
        ...identity,
        startsAt: `${date}T${time}`,
        reason: data.get("reason"),
        divisions: divisions.map((division) => ({
          division,
          theme:
            identity.kind === "annual" ? "" : data.get(`theme-${division}`),
          category:
            identity.kind === "annual"
              ? null
              : data.get(`${formId}-category-${division}`) || null,
        })),
      });
      const eventId = event?.id ?? response.result.id;
      if (banner) {
        try {
          const reserved = await post<{ result: { fileId: string } }>(
            endpoint,
            {
              action: "banner",
              id: eventId,
              revision: event ? event.revision + 1 : 1,
            },
          );
          const uploaded = await fetch(
            `${endpoint}/${eventId}/banner/${reserved.result.fileId}`,
            {
              method: "PUT",
              headers: {
                "Content-Type": "image/jpeg",
                "x-upload-size": String(banner.size),
              },
              body: banner,
            },
          );
          if (!uploaded.ok) throw new Error("No se pudo cargar el banner.");
          setBanner(null);
          setPreview("");
        } catch {
          router.push(`/admin/eventos/${eventId}?carga=fallida`);
          router.refresh();
          return;
        }
      }
      if (!event) router.push(`/admin/eventos/${eventId}`);
      else {
        setMessage("Borrador guardado.");
        setDirty(false);
        router.refresh();
      }
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "No fue posible guardar.",
      );
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  async function announce() {
    if (!event) return;
    setBusy(true);
    onBusyChange?.(true);
    setMessage("");
    setError("");
    try {
      await post(endpoint, {
        action: "announce",
        id: event.id,
        revision: event.revision,
      });
      onAnnounced?.();
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "No fue posible anunciar.",
      );
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return (
    <>
      <p role="status">{message}</p>
      <p role="alert">{error}</p>
      <form
        className="panel stack"
        onSubmit={submit}
        onChange={() => setDirty(true)}
        aria-label={event ? "Editar borrador" : "Nueva competencia"}
      >
        {event && <h2>Editar borrador</h2>}
        <p className="eyebrow">
          {identity.kind === "league"
            ? `Jornada ${identity.jornada} · Liga ${identity.seasonYear}`
            : "Encuentro independiente · No suma puntos de liga"}
        </p>
        <label>
          Título del evento
          <input
            name="title"
            required
            maxLength={120}
            disabled={busy}
            defaultValue={event?.title ?? ""}
            placeholder="Ej. Miradas de Xela"
          />
        </label>
        <label>
          Descripción del evento
          <textarea
            name="description"
            maxLength={2000}
            defaultValue={event?.description ?? ""}
            disabled={busy}
            rows={3}
          />
        </label>
        <label>
          Lugar o enlace del encuentro
          <input
            name="location"
            maxLength={300}
            defaultValue={event?.location ?? ""}
            disabled={busy}
          />
        </label>
        <label>
          Banner del evento (JPEG opcional)
          <input
            type="file"
            accept="image/jpeg"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              if (
                file &&
                (file.type !== "image/jpeg" || file.size > 35_000_000)
              ) {
                setError("Selecciona un JPEG de hasta 35 MB.");
                e.target.value = "";
                return;
              }
              setBanner(file);
              setPreview(file ? URL.createObjectURL(file) : "");
            }}
          />
        </label>
        {(preview || event?.bannerId) && (
          <PhotoInspection
            photo={{
              id: event?.bannerId ?? "local-banner",
              src:
                preview ||
                `/api/events/${event?.id}/banner?r=${event?.revision}`,
              title: "Vista previa del banner del evento",
              context: preview ? "Archivo seleccionado" : "Banner del evento",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={styles.banner}
              src={
                preview ||
                `/api/events/${event?.id}/banner?r=${event?.revision}`
              }
              alt="Vista previa del banner del evento"
            />
          </PhotoInspection>
        )}
        {event?.pendingBannerId && (
          <p role="status">
            Preparando banner. Actualiza la página cuando termine el worker.
          </p>
        )}
        {event?.bannerError && <p role="alert">{event.bannerError}</p>}
        <div className={styles.fields}>
          <label>
            Fecha del encuentro
            <input
              disabled={busy}
              type="date"
              value={date}
              min="2000-01-01"
              max="9999-12-31"
              required
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Hora de inicio (Guatemala)
            <input
              disabled={busy}
              type="time"
              name="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
            />
          </label>
        </div>
        <p className="muted">
          {identity.kind === "annual"
            ? "La jornada anual reúne automáticamente las fotos ganadoras de la temporada; no acepta cargas de socios."
            : "La fecha y hora del encuentro son el límite de recepción de fotografías."}
          {identity.kind === "league" &&
            " Reprogramar conserva la jornada y la temporada."}
        </p>
        {scheduleChanged && (
          <div>
            <label>
              Motivo del cambio de horario
              <input
                disabled={busy}
                name="reason"
                maxLength={500}
                required
                aria-describedby="draft-reason-help"
              />
            </label>
            <small id="draft-reason-help">
              Obligatorio porque cambiaste la fecha u hora guardada. El motivo
              queda en el registro privado de administración.
            </small>
          </div>
        )}
        {identity.kind !== "annual" &&
          divisions.map((division) => {
            const config = event?.divisions.find(
              (item) => item.division === division,
            );
            return (
              <fieldset key={division} className={styles.divisionFields}>
                <legend>División {division}</legend>
                <label>
                  Temática de {division}
                  <input
                    disabled={busy}
                    name={`theme-${division}`}
                    defaultValue={config?.theme ?? ""}
                    maxLength={200}
                  />
                </label>
                <div>
                  <label htmlFor={`${formId}-category-${division}`}>
                    Categoría de {division}
                  </label>
                  <select
                    id={`${formId}-category-${division}`}
                    disabled={busy}
                    name={`${formId}-category-${division}`}
                    defaultValue={config?.category ?? ""}
                  >
                    <option value="">Por definir</option>
                    <option value="bw">Blanco y negro</option>
                    <option value="color">Color</option>
                  </select>
                </div>
              </fieldset>
            );
          })}
        <p className="muted">
          El borrador solo es visible para administradores. Puedes guardar
          temáticas pendientes.
        </p>
        <button disabled={busy}>
          {busy ? "Guardando…" : "Guardar borrador"}
        </button>
      </form>
      {event && (
        <section className="panel" aria-label="Anunciar competencia">
          <h2>Anunciar a los socios</h2>
          <p>
            Se anunciará la configuración guardada que aparece en el resumen.
            Las temáticas, categorías y la jornada quedarán bloqueadas.
          </p>
          {dirty && <p>Guarda tus cambios antes de anunciar.</p>}
          {!complete && (
            <p>
              Completa y guarda las cuatro temáticas y categorías antes de
              anunciar.
            </p>
          )}
          <p>
            {identity.kind === "league"
              ? `Jornada ${identity.jornada} de la Liga ${identity.seasonYear}.`
              : "Encuentro independiente, sin puntos ni clasificación anual."}{" "}
            Recepción hasta {date} a las {time}, hora de Guatemala.
          </p>
          <p>
            Se publicarán el título, descripción, lugar, fecha y banner en la
            agenda pública y el calendario de socios. Las fotografías y
            resultados siguen privados. La fecha de inicio debe estar en el
            futuro.
          </p>
          <button
            type="button"
            className={styles.announce}
            disabled={
              busy || dirty || !complete || Boolean(event.pendingBannerId)
            }
            onClick={() => void announce()}
          >
            <ActionIcon name="globe" />
            Anunciar competencia
          </button>
        </section>
      )}
    </>
  );
}

export function RescheduleForm({
  event,
  onBusyChange,
  onSaved,
}: {
  event: EventView;
  onBusyChange?: (busy: boolean) => void;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(input: FormEvent<HTMLFormElement>) {
    input.preventDefault();
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    const data = new FormData(input.currentTarget);
    try {
      await post(endpoint, {
        action: "reschedule",
        id: event.id,
        revision: event.revision,
        startsAt: `${data.get("date")}T${data.get("time")}`,
        reason: data.get("reason"),
      });
      router.refresh();
      onSaved?.();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No fue posible reprogramar.",
      );
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  const start = localStart(event.startsAt);
  return (
    <form
      className="panel stack"
      onSubmit={submit}
      aria-label="Reprogramar competencia"
    >
      <h2>Reprogramar encuentro</h2>
      <p>
        Las temáticas y categorías están bloqueadas. Solo puedes cambiar el
        horario antes del cierre actual, a una fecha futura.
      </p>
      <div className={styles.fields}>
        <label>
          Nueva fecha
          <input
            disabled={busy}
            name="date"
            type="date"
            min="2000-01-01"
            max="9999-12-31"
            defaultValue={start.slice(0, 10)}
            required
          />
        </label>
        <label>
          Nueva hora (Guatemala)
          <input
            disabled={busy}
            name="time"
            type="time"
            defaultValue={start.slice(11)}
            required
          />
        </label>
      </div>
      <label>
        Motivo de reprogramación
        <input name="reason" maxLength={500} required />
      </label>
      <p className="muted">
        El motivo queda en el registro privado; los socios verán el horario
        vigente y un aviso de actualización.
      </p>
      <p role="alert">{error}</p>
      <button disabled={busy}>
        {busy ? "Guardando…" : "Guardar nuevo horario"}
      </button>
    </form>
  );
}

export function EventTitleForm({
  event,
  onBusyChange,
  onSaved,
}: {
  event: EventView;
  onBusyChange?: (busy: boolean) => void;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="panel stack"
      aria-label="Cambiar título del evento"
      onSubmit={async (input) => {
        input.preventDefault();
        if (busy) return;
        const title = new FormData(input.currentTarget).get("title");
        setBusy(true);
        onBusyChange?.(true);
        setError("");
        try {
          await post(endpoint, {
            action: "rename",
            id: event.id,
            revision: event.revision,
            title,
          });
          router.refresh();
          onSaved?.();
        } catch (failure) {
          setError(
            failure instanceof Error
              ? failure.message
              : "No fue posible cambiar el título.",
          );
        } finally {
          setBusy(false);
          onBusyChange?.(false);
        }
      }}
    >
      <h2>Cambiar título</h2>
      <p className="muted">
        Este cambio no modifica el horario, la convocatoria ni las
        inscripciones.
      </p>
      <label>
        Título del evento
        <input
          name="title"
          required
          maxLength={120}
          defaultValue={event.title ?? ""}
          disabled={busy}
        />
      </label>
      <button disabled={busy}>
        {busy ? "Guardando título…" : "Guardar título"}
      </button>
      <p role="alert">{error}</p>
    </form>
  );
}
