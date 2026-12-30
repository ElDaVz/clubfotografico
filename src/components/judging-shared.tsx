"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { JudgingView } from "../modules/judging/service";
import styles from "./judging.module.css";
import { ProjectionPhotoFrame } from "./judging-projection-scene";
class JudgingHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
async function requestJson(url: string, init: RequestInit, timeoutMs?: number) {
  const deadline = new AbortController();
  const timer = timeoutMs
    ? setTimeout(() => deadline.abort(), timeoutMs)
    : undefined;
  try {
    const response = await fetch(url, {
      ...init,
      signal: init.signal
        ? AbortSignal.any([init.signal, deadline.signal])
        : deadline.signal,
    });
    const result = await response.json();
    if (!response.ok)
      throw new JudgingHttpError(
        result.error ?? "No fue posible guardar.",
        response.status,
      );
    return result;
  } catch (error) {
    if (init.signal?.aborted)
      throw new DOMException("Solicitud cancelada.", "AbortError");
    if (timeoutMs && (deadline.signal.aborted || error instanceof TypeError))
      throw new Error(
        init.method === "POST"
          ? "No se recibió confirmación. Revisa el estado antes de repetir la acción."
          : "No fue posible actualizar el estado. Reconectando…",
        { cause: error },
      );
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
export async function judgingRequest(
  url: string,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
  options: { timeoutMs?: number; signal?: AbortSignal } = {},
) {
  return requestJson(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: options.signal,
    },
    options.timeoutMs,
  );
}
export function useJudgingWrite(context: string) {
  const lifecycle = useRef<{
    context: string;
    controller: AbortController;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = { context, controller };
    return () => {
      controller.abort();
      lifecycle.current = null;
    };
  }, [context]);
  return useCallback(
    (
      url: string,
      body: Record<string, unknown>,
      headers: Record<string, string> = {},
    ) => {
      if (!lifecycle.current || lifecycle.current.context !== context)
        return Promise.reject(
          new DOMException("Solicitud cancelada.", "AbortError"),
        );
      return judgingRequest(url, body, headers, {
        timeoutMs: 15_000,
        signal: lifecycle.current.controller.signal,
      });
    },
    [context],
  );
}
type ViewContext = {
  code?: string;
  administrator?: boolean;
  assignmentId?: string;
};
function viewHeaders({
  code,
  administrator,
  assignmentId,
}: ViewContext): Record<string, string> {
  if (code) return { "x-projection-code": code };
  if (administrator) return { "x-judging-view": "admin" };
  return assignmentId ? { "x-judge-assignment": assignmentId } : {};
}
export function useJudging(
  eventId: string,
  { code, administrator = false, assignmentId }: ViewContext = {},
) {
  const [view, setView] = useState<JudgingView | null>(null),
    [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const refresh = useRef<() => Promise<JudgingView | null>>(async () => null);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running: Promise<JudgingView | null> | null = null;
    const controller = new AbortController();
    function read(): Promise<JudgingView | null> {
      if (stopped) return Promise.resolve(null);
      if (running) return running;
      clearTimeout(timer);
      running = (async () => {
        try {
          const result = await requestJson(
            `/api/judging/${eventId}`,
            {
              cache: "no-store",
              headers: viewHeaders({ code, administrator, assignmentId }),
              signal: controller.signal,
            },
            10_000,
          );
          if (stopped) return null;
          setView(result);
          setError("");
          setErrorStatus(null);
          return result as JudgingView;
        } catch (e) {
          if (
            !stopped &&
            e instanceof JudgingHttpError &&
            [401, 403, 404].includes(e.status)
          )
            setView(null);
          if (!stopped) {
            setErrorStatus(e instanceof JudgingHttpError ? e.status : null);
            setError(
              e instanceof Error ? e.message : "Sin conexión. Reconectando…",
            );
          }
          return null;
        } finally {
          running = null;
          if (!stopped) timer = setTimeout(() => void read(), 2000);
        }
      })();
      return running;
    }
    // A mutation needs a read begun AFTER it, not an already-running poll.
    refresh.current = async () => {
      if (running) await running;
      return read();
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [eventId, code, administrator, assignmentId]);
  return {
    view,
    error,
    errorStatus,
    refresh: useCallback(() => refresh.current(), []),
  };
}

class PhotoError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}
// Recent downloads: the upcoming photograph waits here until it is shown, and
// the administrator's two views of one photograph share a single download.
const photoDownloads = new Map<string, Promise<Blob>>();
const MAX_DOWNLOADS = 6;
function downloadPhoto(
  eventId: string,
  entryId: string,
  context: ViewContext,
  preview: boolean,
) {
  const key = photoKey(eventId, entryId, context, preview);
  const recent = photoDownloads.get(key);
  if (recent) {
    photoDownloads.delete(key);
    photoDownloads.set(key, recent);
    return recent;
  }
  const download = (async () => {
    const response = await fetch(
      `/api/judging/${eventId}/photo/${entryId}${preview ? "?size=preview" : ""}`,
      { headers: viewHeaders(context), cache: "no-store" },
    );
    if (!response.ok)
      throw new PhotoError(
        response.status === 404
          ? "El archivo de la fotografía no está disponible. Avisa al administrador."
          : response.status === 401 || response.status === 403
            ? "No tienes acceso a esta fotografía."
            : "No fue posible cargar la fotografía. Comprueba el almacenamiento.",
        response.status === 429 || response.status >= 500,
      );
    return response.blob();
  })();
  photoDownloads.set(key, download);
  download.catch(() => {
    if (photoDownloads.get(key) === download) photoDownloads.delete(key);
  });
  for (const oldest of photoDownloads.keys()) {
    if (photoDownloads.size <= MAX_DOWNLOADS) break;
    photoDownloads.delete(oldest);
  }
  return download;
}
function photoKey(
  eventId: string,
  entryId: string | undefined,
  { code, assignmentId }: ViewContext,
  preview: boolean,
) {
  return `${eventId}-${entryId}-${preview}-${code ?? assignmentId ?? "admin"}`;
}

export function JudgingPhoto({
  eventId,
  photo,
  nextPhotoId = null,
  bubbles = [],
  code,
  assignmentId,
  zoomControls = true,
  thumbnail = false,
  projection = false,
  onReadyChange,
}: {
  eventId: string;
  photo: { id: string; label?: string; title?: string; code?: string } | null;
  nextPhotoId?: string | null;
  bubbles?: number[];
  code?: string;
  assignmentId?: string;
  zoomControls?: boolean;
  thumbnail?: boolean;
  projection?: boolean;
  onReadyChange?: (ready: boolean) => void;
}) {
  const [image, setImage] = useState({
    key: "",
    url: "",
    error: "",
    final: false,
  });
  const [zoom, setZoom] = useState(false);
  const entryId = photo?.id;
  const imageKey = photoKey(
    eventId,
    entryId,
    { code, assignmentId },
    thumbnail,
  );
  useEffect(() => {
    onReadyChange?.(false);
    if (!entryId) return;
    const context = { code, assignmentId };
    const objects: string[] = [];
    let stopped = false;
    let settled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    function show(blob: Blob, final: boolean) {
      if (stopped || (settled && !final)) return;
      settled ||= final;
      const url = URL.createObjectURL(blob);
      objects.push(url);
      setImage({ key: imageKey, url, error: "", final });
    }
    async function load() {
      try {
        const blob = await downloadPhoto(eventId, entryId!, context, thumbnail);
        show(blob, true);
      } catch (e) {
        if (stopped) return;
        settled = true;
        if ((!(e instanceof PhotoError) || e.retryable) && failures < 3)
          retry = setTimeout(() => void load(), 1000 * 2 ** failures++);
        setImage({
          key: imageKey,
          url: "",
          error: e instanceof Error ? e.message : "Error de imagen.",
          final: false,
        });
      }
    }
    async function start() {
      // The gallery version appears first; the full-resolution one replaces it.
      if (!thumbnail && !photoDownloads.has(imageKey))
        await Promise.race([
          downloadPhoto(eventId, entryId!, context, true).then(
            (blob) => show(blob, false),
            () => undefined,
          ),
          new Promise((resolve) => {
            retry = setTimeout(resolve, 5000);
          }),
        ]);
      clearTimeout(retry);
      if (!stopped) await load();
    }
    void start();
    return () => {
      stopped = true;
      clearTimeout(retry);
      for (const object of objects) URL.revokeObjectURL(object);
    };
  }, [
    eventId,
    entryId,
    code,
    assignmentId,
    thumbnail,
    imageKey,
    onReadyChange,
  ]);
  const loaded = image.key === imageKey && image.final;
  useEffect(() => {
    // Only once the current photograph has finished, so it keeps priority.
    if (loaded && nextPhotoId && !thumbnail)
      downloadPhoto(eventId, nextPhotoId, { code, assignmentId }, false).catch(
        () => undefined,
      );
  }, [loaded, nextPhotoId, thumbnail, eventId, code, assignmentId]);
  const current = image.key === imageKey ? image : null;
  const content = (
    <section className={thumbnail ? styles.thumbnail : styles.photoBlock}>
      <div className={`${styles.photo} ${zoom ? styles.zoomed : ""}`}>
        {current?.url ? (
          // Private authenticated blob: bypass public image optimization.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current.url}
            alt={photo?.title ?? "Fotografía anónima"}
            onLoad={(event) => {
              if (
                current.final &&
                // Not a late event from the gallery version it replaces.
                event.currentTarget.currentSrc === current.url &&
                event.currentTarget.naturalWidth > 0
              )
                onReadyChange?.(true);
            }}
            onError={() => {
              if (!current.final) return;
              photoDownloads.delete(imageKey);
              onReadyChange?.(false);
              setImage({
                key: imageKey,
                url: "",
                error:
                  "No fue posible mostrar esta fotografía. Recarga para intentar de nuevo.",
                final: false,
              });
            }}
          />
        ) : (
          <p role="status">{current?.error || "Cargando fotografía…"}</p>
        )}
        {bubbles.length > 0 && <ScoreReveal scores={bubbles} />}
      </div>
      {!thumbnail && zoomControls && (
        <div className={styles.row}>
          <button
            type="button"
            className="secondary"
            onClick={() => setZoom(!zoom)}
            disabled={!current?.url}
          >
            {zoom ? "Ver foto completa" : "Ampliar"}
          </button>
          {photo?.title && (
            <span className={styles.compact}>
              {photo.title} · {photo.code}
            </span>
          )}
        </div>
      )}
    </section>
  );
  return projection ? (
    <ProjectionPhotoFrame
      src={current?.url}
      variant={thumbnail ? "result" : "photo"}
    >
      {content}
    </ProjectionPhotoFrame>
  ) : (
    content
  );
}

export function ScoreReveal({ scores }: { scores: number[] }) {
  return (
    <div
      className={styles.bubbles}
      role="status"
      aria-live="polite"
      aria-label={`Punteos: ${scores.join(", ")}`}
    >
      {scores.map((score, index) => (
        <span key={index}>{score}</span>
      ))}
    </div>
  );
}

export function JudgingIcon({
  name,
}: {
  name: "check" | "live" | "places" | "rounds" | "comments";
}) {
  const paths = {
    check: "m5 12 4 4L19 6",
    live: "M3 4h18v13H3z M8 21h8 M12 17v4",
    places: "M3 13h6v8H3z M9 3h6v18H9z M15 9h6v12h-6z",
    rounds: "M4 5h16 M4 12h16 M4 19h16",
    comments: "M3 3h18v13H8l-5 5z",
  };
  return (
    <svg
      aria-hidden="true"
      className={styles.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
