"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { EventView } from "../modules/competitions/service";
import type { listSubmissions } from "../modules/competitions/submissions";
import { MAX_BYTES, technicalFields } from "../modules/media/rules";
import { formatDay, formatStart } from "../modules/competitions/rules";
import { PhotoInspection } from "./photo-inspection";
import { ActionIcon } from "./action-icon";
import { EventDialog } from "./event-dialog";
import { post } from "./api";
import styles from "./photo-submissions.module.css";

type Row = Awaited<ReturnType<typeof listSubmissions>>[number];
type Owner = { id: string; name: string; division: string; active: boolean };
const statuses: Record<string, string> = {
  ready: "Lista",
  processing: "Procesando",
  error: "Revisar",
  empty: "Vacío",
};
function upload(fileId: string, file: File, progress: (value: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/submissions/${fileId}/upload`);
    xhr.setRequestHeader("Content-Type", "image/jpeg");
    xhr.setRequestHeader("X-Upload-Size", String(file.size));
    xhr.timeout = 150_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        let message = "No fue posible subir la fotografía.";
        try {
          message = JSON.parse(xhr.responseText).error ?? message;
        } catch {
          // A non-JSON proxy response keeps the fallback message.
        }
        reject(new Error(message));
      }
    };
    xhr.onerror = () =>
      reject(
        new Error(
          "Se perdió la conexión. Recarga para revisar el estado de la transferencia.",
        ),
      );
    xhr.ontimeout = () =>
      reject(
        new Error(
          "La transferencia tardó demasiado. Recarga para revisar su estado.",
        ),
      );
    xhr.send(file);
  });
}
function PhotoSlot({
  slot,
  entry,
  closed,
  enabled,
  onRefresh,
  eventId,
  memberId,
  hidden,
  galleryBusy,
  onBusyChange,
}: {
  slot: number;
  entry?: Row;
  closed: boolean;
  enabled: boolean;
  onRefresh: () => Promise<void>;
  eventId: string;
  memberId: string;
  hidden: boolean;
  galleryBusy: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [progress, setProgress] = useState<number | null>(null);
  const confirmation = useRef<HTMLFormElement>(null);
  const [localPreview, setLocalPreview] = useState<{
    url: string;
    baseline: string | null;
    revision: number;
  } | null>(null);
  useEffect(
    () => () => {
      if (localPreview) URL.revokeObjectURL(localPreview.url);
    },
    [localPreview],
  );
  const showLocal =
    localPreview &&
    localPreview.baseline === (entry?.mediaId ?? null) &&
    (localPreview.revision === (entry?.revision ?? 0) ||
      Boolean(entry?.pendingId));
  function setWorking(value: boolean) {
    setBusy(value);
    onBusyChange(value);
  }
  const pending = Boolean(entry?.pendingId),
    accepted = Boolean(entry?.mediaId);
  const disabled = closed || busy || galleryBusy || pending || !enabled;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget,
      data = new FormData(form),
      file = data.get("photo") as File;
    const technical = Object.fromEntries(
      Object.keys(technicalFields).map((key) => [key, data.get(key) ?? ""]),
    );
    setMessage("");
    setWorking(true);
    try {
      if (file?.size) {
        if (file.size > MAX_BYTES)
          throw new Error("El JPEG debe pesar como máximo 35 MB.");
        const reserved = await post<{
          result: { id: string; fileId: string; revision: number };
        }>("/api/submissions", {
          action: "reserve",
          eventId,
          memberId,
          slot,
          revision: entry?.revision ?? 0,
          title: data.get("title"),
          technical,
        });
        setProgress(0);
        await upload(reserved.result.fileId, file, setProgress);
        setMessage("Archivo recibido. Validando la fotografía…");
      } else if (accepted) {
        await post("/api/submissions", {
          action: "edit",
          id: entry!.id,
          revision: entry!.revision,
          title: data.get("title"),
          technical,
        });
        setMessage("Datos guardados.");
      } else throw new Error("Selecciona una fotografía JPEG.");
      await onRefresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "No fue posible guardar.",
      );
      await onRefresh().catch(() => {});
    } finally {
      setWorking(false);
      setProgress(null);
    }
  }
  async function withdraw() {
    if (!entry || closed || busy) return;
    setWorking(true);
    setMessage("");
    try {
      await post("/api/submissions", {
        action: "withdraw",
        id: entry.id,
        revision: entry.revision,
      });
      setLocalPreview(null);
      confirmation.current?.closest("dialog")?.close();
      await onRefresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No fue posible retirar la fotografía.",
      );
    } finally {
      setWorking(false);
    }
  }
  return (
    <article
      hidden={hidden}
      className={styles.slot}
      aria-label={`Fotografía ${slot}`}
    >
      <div className={styles.heading}>
        <h3>Fotografía {slot}</h3>
        <span className={styles.badge}>
          {busy ? "Transfiriendo" : statuses[entry?.status ?? "empty"]}
        </span>
      </div>
      <div className={styles.content}>
        <div className={styles.visual}>
          <div className={styles.preview}>
            {showLocal ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={localPreview.url}
                alt="Vista previa del archivo seleccionado"
              />
            ) : accepted ? (
              <PhotoInspection
                photo={{
                  id: entry!.id,
                  src: `/api/submissions/${entry!.mediaId}/file`,
                  title: entry!.title,
                  context: "Fotografía inscrita",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/submissions/${entry!.mediaId}/file`}
                  alt={entry!.title}
                />
              </PhotoInspection>
            ) : (
              <p>
                {pending
                  ? "Estamos preparando tu fotografía…"
                  : "Tu próxima mirada empieza aquí"}
              </p>
            )}
          </div>
          {showLocal && (
            <p className="muted">
              Vista previa del archivo seleccionado. Se inscribirá cuando
              termine la validación.
            </p>
          )}
          {accepted &&
            (entry!.original?.removed ? (
              <p className="muted">El archivo original ya se eliminó.</p>
            ) : (
              <>
                <a href={`/api/submissions/${entry!.mediaId}/file?original=1`}>
                  Descargar original
                </a>
                {entry!.original?.expiresAt && (
                  <p className="muted">
                    Disponible hasta el {formatDay(entry!.original.expiresAt)}.
                  </p>
                )}
              </>
            ))}
          {pending && (
            <p role="status">
              {entry?.pendingTitle} · En espera de validación.{" "}
              {accepted
                ? "La fotografía anterior sigue inscrita."
                : "Todavía no está inscrita."}
            </p>
          )}
          {entry?.error && (
            <p role="alert">
              {entry.error}{" "}
              {accepted
                ? "Conservamos tu fotografía anterior."
                : "Puedes intentarlo otra vez antes del cierre."}
            </p>
          )}
        </div>
        <div className={styles.editor}>
          <form key={entry?.revision ?? 0} className="stack" onSubmit={save}>
            <fieldset disabled={disabled} className={styles.fields}>
              <label>
                Título de la fotografía
                <input
                  name="title"
                  required
                  maxLength={120}
                  defaultValue={entry?.title ?? ""}
                />
              </label>
              <label>
                {accepted ? "Reemplazar JPEG" : "Archivo JPEG"}
                <input
                  name="photo"
                  type="file"
                  accept="image/jpeg,.jpg,.jpeg"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    setLocalPreview(
                      file
                        ? {
                            url: URL.createObjectURL(file),
                            baseline: entry?.mediaId ?? null,
                            revision: entry?.revision ?? 0,
                          }
                        : null,
                    );
                  }}
                  required={!accepted}
                />
              </label>
              <p className="muted">
                Hasta 35 MB y 100 megapíxeles. Conserva tu propia copia: los
                originales se eliminan a partir de 90 días después de publicar
                los resultados.
              </p>
              <details>
                <summary>Datos técnicos (Opcional)</summary>
                <div className={styles.technical}>
                  {Object.entries(technicalFields).map(([key, label]) => (
                    <label key={key}>
                      {label} (Opcional)
                      <input
                        name={key}
                        maxLength={100}
                        defaultValue={entry?.technical[key] ?? ""}
                      />
                    </label>
                  ))}
                </div>
              </details>
              <button>
                {accepted ? "Guardar datos o reemplazar" : "Subir fotografía"}
              </button>
            </fieldset>
            {progress !== null && (
              <label>
                Transferencia: {progress}%
                <progress max={100} value={progress} />
              </label>
            )}
            <p role="status">{message}</p>
          </form>
          {(accepted || pending) && !closed && (
            <EventDialog
              id={`retirar-${entry!.id}`}
              title={`Retirar fotografía ${slot}`}
              triggerLabel="Retirar fotografía"
              busy={busy}
              destructive
            >
              <p>
                Se retirará{" "}
                {entry?.title || entry?.pendingTitle || `la fotografía ${slot}`}{" "}
                y cualquier reemplazo pendiente. Sus archivos se eliminarán; el
                registro de auditoría se conserva.
              </p>
              <p role="alert">{message}</p>
              <form
                ref={confirmation}
                onSubmit={(event) => {
                  event.preventDefault();
                  void withdraw();
                }}
                className="toolbar"
              >
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    confirmation.current?.closest("dialog")?.close()
                  }
                >
                  Cancelar
                </button>
                <button disabled={busy}>
                  {busy ? "Retirando…" : "Confirmar retiro"}
                </button>
              </form>
            </EventDialog>
          )}
        </div>
      </div>
    </article>
  );
}
export function PhotoSubmissions({
  event,
  initial,
  memberId,
  memberDivision,
  owners,
  enabled,
  administration = false,
  onSnapshot,
}: {
  administration?: boolean;
  onSnapshot?: (rows: Row[]) => void;
  event: EventView;
  initial: Row[];
  memberId?: string;
  memberDivision?: string;
  owners?: Owner[];
  enabled: boolean;
}) {
  const [rows, setRows] = useState(initial),
    [owner, setOwner] = useState(memberId ?? ""),
    [division, setDivision] = useState(""),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [closed, setClosed] = useState(event.status === "closed");
  const [activeSlot, setActiveSlot] = useState(1);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const refresh = useCallback(async () => {
    const response = await fetch(`/api/submissions?event=${event.id}`, {
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error);
    setRows(body.result);
    onSnapshot?.(body.result);
    setError("");
  }, [event.id, onSnapshot]);
  useEffect(() => {
    const timer = setInterval(() => {
      setClosed(Date.now() >= new Date(event.startsAt).getTime());
      void refresh().catch(() =>
        setError(
          "No fue posible actualizar el estado. Recarga antes de continuar.",
        ),
      );
    }, 3000);
    return () => clearInterval(timer);
  }, [refresh, event.startsAt]);
  const owned = rows.filter((row) => row.memberId === owner);
  const currentDivision =
    owned[0]?.division ??
    owners?.find((item) => item.id === owner)?.division ??
    memberDivision;
  const config = event.divisions.find(
    (item) => item.division === currentDivision,
  );
  const filtered = rows.filter(
    (row) =>
      (!owner || row.memberId === owner) &&
      (!division || row.division === division) &&
      (!status || row.status === status),
  );
  return (
    <section
      className={`${styles.section} ${administration ? styles.adminSection : ""}`}
      aria-labelledby="photo-submissions-title"
    >
      {!administration && <p className="eyebrow">Convocatoria privada</p>}
      <h2 id="photo-submissions-title">
        {owners ? "Fotografías del evento" : "Mis fotografías"}
      </h2>
      {!administration && (
        <p>
          Cierre: {formatStart(event.startsAt)} · Guatemala. Máximo cuatro
          fotografías por socio.
        </p>
      )}
      {!enabled && (
        <p role="status">
          El almacenamiento de fotografías todavía no está configurado. Contacta
          al administrador.
        </p>
      )}
      {closed && (
        <p className="panel">
          La convocatoria cerró. Puedes consultar tus fotografías; las
          transferencias oportunas siguen validándose.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {owners && (
        <>
          <div
            className={
              administration ? styles.adminFilters : `panel ${styles.filters}`
            }
          >
            <label>
              Socio
              <select
                aria-label="Socio"
                value={owner}
                onChange={(event) => setOwner(event.target.value)}
              >
                <option value="">Todos los socios</option>
                {owners.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.active ? "" : " (Inactivo)"}
                  </option>
                ))}
              </select>
            </label>
            {administration ? (
              <div
                className={styles.divisionChips}
                role="group"
                aria-label="Filtrar fotografías por división"
              >
                <span>División</span>
                {["", "Master", "A", "B", "C"].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={division === value}
                    onClick={() => setDivision(value)}
                  >
                    {value || "Todas"}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <label>
                  División
                  <select
                    aria-label="División"
                    value={division}
                    onChange={(event) => setDivision(event.target.value)}
                  >
                    <option value="">Todas</option>
                    {["Master", "A", "B", "C"].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label>
              Estado de fotografía
              <select
                aria-label="Estado de fotografía"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="">Todos</option>
                {Object.entries(statuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p>{filtered.length} espacios registrados</p>
          {administration ? (
            <div className={styles.adminPhotos}>
              {filtered.map((row) => (
                <article key={row.id} className={styles.adminPhoto}>
                  {row.mediaId ? (
                    <PhotoInspection
                      photo={{
                        id: row.mediaId,
                        src: `/api/submissions/${row.mediaId}/file`,
                        title: row.title || "Sin título",
                        author: row.name,
                        division: row.division,
                        context: "Fotografías del evento",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/submissions/${row.mediaId}/file`}
                        alt={row.title || "Fotografía del evento"}
                        loading="lazy"
                      />
                    </PhotoInspection>
                  ) : (
                    <div className={styles.photoPlaceholder}>
                      <ActionIcon name="camera" />
                      <span>{statuses[row.status]}</span>
                    </div>
                  )}
                  <div className={styles.photoInfo}>
                    <span className={styles.photoDivision}>
                      División {row.division}
                    </span>
                    <h3>{row.title || row.pendingTitle || "Sin título"}</h3>
                    <p>
                      {row.name} · Espacio {row.slot}
                    </p>
                    <span className={styles.photoStatus}>
                      {statuses[row.status]}
                    </span>
                  </div>
                </article>
              ))}
              {!filtered.length && (
                <p className={styles.emptyPhotos}>
                  {rows.length
                    ? "No hay fotografías que coincidan con los filtros."
                    : "Aún no hay fotografías."}
                </p>
              )}
            </div>
          ) : (
            <>
              <div className={styles.table}>
                <table>
                  <thead>
                    <tr>
                      <th>Socio</th>
                      <th>División</th>
                      <th>Espacio</th>
                      <th>Título</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row) => (
                      <tr key={row.id}>
                        <td>{row.name}</td>
                        <td>{row.division}</td>
                        <td>{row.slot}</td>
                        <td>{row.title || row.pendingTitle || "—"}</td>
                        <td>{statuses[row.status]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {!owner && !administration && (
            <p className="muted">
              Selecciona un socio para revisar sus cuatro espacios o subir una
              fotografía en su nombre.
            </p>
          )}
        </>
      )}
      {(owner || administration) && (
        <div className={administration ? styles.adminManager : undefined}>
          {owner && !administration && (
            <>
              <p className="panel">
                {owners
                  ? owners.find((item) => item.id === owner)?.name
                  : "Tu participación"}{" "}
                · División {currentDivision ?? "asignada"}
                {config
                  ? ` · ${config.theme} · ${config.category === "bw" ? "Blanco y negro" : "Color"}`
                  : ""}
              </p>
              <p>
                {owned.filter((row) => row.mediaId).length} de 4 fotografías
                inscritas · {owned.filter((row) => row.pendingId).length} en
                validación
              </p>
            </>
          )}
          <EventDialog
            key={administration ? event.id : owner}
            id={administration ? `subir-${event.id}` : `fotografias-${owner}`}
            openFromHash={!administration}
            title={owners ? "Fotografías del socio" : "Mis fotografías"}
            triggerLabel={
              owners
                ? administration
                  ? closed
                    ? "Revisar fotografías de un socio"
                    : "Subir por un socio"
                  : "Administrar fotografías"
                : "Ver mis fotografías"
            }
            triggerIcon={
              administration ? <ActionIcon name="upload" /> : undefined
            }
            busy={galleryBusy}
            wide
          >
            {administration && (
              <label>
                Socio para fotografías
                <select
                  value={owner}
                  disabled={galleryBusy}
                  onChange={(event) => {
                    setOwner(event.target.value);
                    setActiveSlot(1);
                  }}
                >
                  <option value="">Selecciona un socio</option>
                  {owners?.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                      {member.active ? "" : " (Inactivo)"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {owner && (
              <>
                <nav
                  className={styles.carousel}
                  aria-label="Carrusel de fotografías"
                >
                  <button
                    type="button"
                    className="secondary"
                    disabled={galleryBusy}
                    aria-label="Fotografía anterior"
                    onClick={() =>
                      setActiveSlot((value) => (value === 1 ? 4 : value - 1))
                    }
                  >
                    ←
                  </button>
                  <div className={styles.positions}>
                    {[1, 2, 3, 4].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className="secondary"
                        disabled={galleryBusy}
                        aria-label={`Ir a fotografía ${value}`}
                        aria-current={activeSlot === value ? "step" : undefined}
                        onClick={() => setActiveSlot(value)}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={galleryBusy}
                    aria-label="Fotografía siguiente"
                    onClick={() =>
                      setActiveSlot((value) => (value === 4 ? 1 : value + 1))
                    }
                  >
                    →
                  </button>
                </nav>
                <p role="status" className={styles.position}>
                  Fotografía {activeSlot} de 4
                </p>
                {[1, 2, 3, 4].map((slot) => {
                  const entry = owned.find((row) => row.slot === slot);
                  return (
                    <PhotoSlot
                      key={`${owner}-${slot}`}
                      slot={slot}
                      hidden={activeSlot !== slot}
                      galleryBusy={galleryBusy}
                      onBusyChange={setGalleryBusy}
                      entry={entry}
                      closed={closed}
                      enabled={
                        enabled &&
                        (!owners ||
                          Boolean(
                            owners.find((item) => item.id === owner)?.active,
                          ))
                      }
                      onRefresh={refresh}
                      eventId={event.id}
                      memberId={owner}
                    />
                  );
                })}
              </>
            )}
          </EventDialog>
        </div>
      )}
    </section>
  );
}
