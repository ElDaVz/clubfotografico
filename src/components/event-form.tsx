"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EventView } from "../modules/competitions/service";
import {
  divisions,
  lastTuesday,
  localStart,
} from "../modules/competitions/rules";
import { post } from "./api";
import styles from "./events.module.css";

const months = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
];
const endpoint = "/api/admin/eventos";

export function EventForm({
  event,
  defaultYear,
  defaultMonth,
  onBusyChange,
  knownEvents = [],
}: {
  event?: EventView;
  knownEvents?: EventView[];
  defaultYear: number;
  defaultMonth: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [banner, setBanner] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [periodChoice, setPeriodChoice] = useState("");
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);
  const router = useRouter();
  const [date, setDate] = useState(
    event
      ? localStart(event.startsAt).slice(0, 10)
      : lastTuesday(defaultYear, defaultMonth),
  );
  const [year, setYear] = useState(String(defaultYear));
  const [month, setMonth] = useState(defaultMonth);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [time, setTime] = useState(
    event ? localStart(event.startsAt).slice(11) : "",
  );
  const currentOfficial = knownEvents.find(
    (item) =>
      item.official &&
      item.id !== event?.id &&
      item.year === Number(year) &&
      item.month === month,
  );
  const reviewPeriod = Boolean(
    currentOfficial &&
      (!event || event.year !== Number(year) || event.month !== month),
  );
  const scheduleChanged = Boolean(
    event && `${date}T${time}` !== localStart(event.startsAt),
  );
  const suggestedDate =
    /^\d{4}$/.test(year) && Number(year) >= 2000 && Number(year) <= 9999
      ? lastTuesday(Number(year), month)
      : "";
  const complete = event?.divisions.every(
    (config) => config.theme && config.category,
  );

  function changePeriod(nextYear: string, nextMonth: number) {
    setPeriodChoice("");
    setYear(nextYear);
    setMonth(nextMonth);
    if (
      /^\d{4}$/.test(nextYear) &&
      Number(nextYear) >= 2000 &&
      Number(nextYear) <= 9999
    )
      setDate(lastTuesday(Number(nextYear), nextMonth));
  }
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
        periodChoice: reviewPeriod ? periodChoice : undefined,
        reviewedOfficialId: reviewPeriod ? currentOfficial?.id : undefined,
        reviewedOfficialRevision: reviewPeriod
          ? currentOfficial?.revision
          : undefined,
        year: Number(year),
        month,
        startsAt: `${date}T${time}`,
        reason: data.get("reason"),
        divisions: divisions.map((division) => ({
          division,
          theme: data.get(`theme-${division}`),
          category: data.get(`category-${division}`) || null,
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
    setMessage("");
    setError("");
    try {
      await post(endpoint, {
        action: "announce",
        id: event.id,
        revision: event.revision,
      });
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "No fue posible anunciar.",
      );
    } finally {
      setBusy(false);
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
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className={styles.banner}
            src={
              preview || `/api/events/${event?.id}/banner?r=${event?.revision}`
            }
            alt="Vista previa del banner del evento"
          />
        )}
        {event?.pendingBannerId && (
          <p role="status">
            Preparando banner. Actualiza la página cuando termine el worker.
          </p>
        )}
        {event?.bannerError && <p role="alert">{event.bannerError}</p>}
        <div className={styles.fields}>
          <label>
            Año de la competencia
            <input
              disabled={busy}
              type="number"
              min={2000}
              max={9999}
              required
              value={year}
              onChange={(e) => changePeriod(e.target.value, month)}
            />
          </label>
          <div>
            <label htmlFor="event-month">Mes de la competencia</label>
            <select
              id="event-month"
              disabled={busy}
              value={month}
              onChange={(e) => changePeriod(year, Number(e.target.value))}
            >
              {months.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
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
          Último martes sugerido: {suggestedDate || "selecciona un año"}. El
          inicio es el límite de la convocatoria. Diciembre se reserva para la
          gala anual.
        </p>
        {reviewPeriod && currentOfficial && (
          <fieldset className="panel stack">
            <legend>Ya hay una competencia oficial este mes</legend>
            <p>
              {currentOfficial.title} cuenta para la liga y los premios
              oficiales.
            </p>
            <label>
              Resultados de este evento
              <select
                required
                value={periodChoice}
                disabled={busy}
                onChange={(e) => setPeriodChoice(e.target.value)}
              >
                <option value="">Selecciona una opción</option>
                <option value="keep">
                  Conservar la oficial; este evento no suma a la liga
                </option>
                <option value="replace">
                  Este evento será el oficial del mes
                </option>
              </select>
            </label>
            {periodChoice === "replace" && (
              <label>
                <input type="checkbox" required disabled={busy} /> Confirmo
                sustituir la competencia oficial del mes.
              </label>
            )}
          </fieldset>
        )}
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
        {divisions.map((division) => {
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
                <label htmlFor={`category-${division}`}>
                  Categoría de {division}
                </label>
                <select
                  id={`category-${division}`}
                  disabled={busy}
                  name={`category-${division}`}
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
            Las temáticas, categorías y el mes quedarán bloqueados.
          </p>
          {dirty && <p>Guarda tus cambios antes de anunciar.</p>}
          {!complete && (
            <p>
              Completa y guarda las cuatro temáticas y categorías antes de
              anunciar.
            </p>
          )}
          <details key={event.revision}>
            <summary>Revisar anuncio</summary>
            <p>
              Se publicarán el título, descripción, lugar, fecha y banner en la
              agenda pública y el calendario de socios. Las fotografías y
              resultados siguen privados. La fecha de inicio debe estar en el
              futuro.
            </p>
            <button
              disabled={
                busy || dirty || !complete || Boolean(event.pendingBannerId)
              }
              onClick={() => void announce()}
            >
              Anunciar competencia
            </button>
          </details>
        </section>
      )}
    </>
  );
}

export function RescheduleForm({ event }: { event: EventView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(input: FormEvent<HTMLFormElement>) {
    input.preventDefault();
    setBusy(true);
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
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No fue posible reprogramar.",
      );
    } finally {
      setBusy(false);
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

export function EventTitleForm({ event }: { event: EventView }) {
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
        setError("");
        try {
          await post(endpoint, {
            action: "rename",
            id: event.id,
            revision: event.revision,
            title,
          });
          router.refresh();
        } catch (failure) {
          setError(
            failure instanceof Error
              ? failure.message
              : "No fue posible cambiar el título.",
          );
        } finally {
          setBusy(false);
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
