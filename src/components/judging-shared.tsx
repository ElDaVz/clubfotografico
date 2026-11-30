"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { JudgingView } from "../modules/judging/service";
import styles from "./judging.module.css";
export async function judgingRequest(
  url: string,
  body: Record<string, unknown>,
) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "No fue posible guardar.");
  return result;
}
export function useJudging(
  eventId: string,
  code?: string,
  administrator = false,
) {
  const [view, setView] = useState<JudgingView | null>(null),
    [error, setError] = useState("");
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    let running = false;
    async function read() {
      if (running || stopped) return;
      running = true;
      clearTimeout(timer);
      try {
        const response = await fetch(`/api/judging/${eventId}`, {
          cache: "no-store",
          headers: code
            ? { "x-projection-code": code }
            : administrator
              ? { "x-judging-view": "admin" }
              : {},
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!stopped) {
          setView(result);
          setError("");
        }
      } catch (e) {
        if (!stopped) {
          setError(
            e instanceof Error ? e.message : "Sin conexión. Reconectando…",
          );
          setView(null);
        }
      } finally {
        running = false;
        if (!stopped) timer = setTimeout(read, 2000);
      }
    }
    refresh.current = () => {
      void read();
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [eventId, code, administrator]);
  return { view, error, refresh: useCallback(() => refresh.current(), []) };
}
export function JudgingPhoto({
  eventId,
  photo,
  bubbles = [],
  code,
}: {
  eventId: string;
  photo: JudgingView["photo"];
  bubbles?: number[];
  code?: string;
}) {
  const [url, setUrl] = useState(""),
    [error, setError] = useState(""),
    [zoom, setZoom] = useState(false);
  const entryId = photo?.id;
  useEffect(() => {
    if (!entryId) return;
    const controller = new AbortController();
    let object = "";
    let stopped = false;
    async function load() {
      try {
        const response = await fetch(
          `/api/judging/${eventId}/photo/${entryId}`,
          {
            headers: code ? { "x-projection-code": code } : {},
            signal: controller.signal,
          },
        );
        if (!response.ok)
          throw new Error("No fue posible cargar la fotografía. Reintenta.");
        const blob = await response.blob();
        if (stopped) return;
        object = URL.createObjectURL(blob);
        setUrl(object);
      } catch (e) {
        if (!stopped)
          setError(e instanceof Error ? e.message : "Error de imagen.");
      }
    }
    void load();
    return () => {
      stopped = true;
      controller.abort();
      if (object) URL.revokeObjectURL(object);
    };
  }, [eventId, entryId, code]);
  return (
    <section>
      <div className={`${styles.photo} ${zoom ? styles.zoomed : ""}`}>
        {url ? (
          // Private authenticated blob: bypass public image optimization.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={photo?.label ?? "Fotografía anónima"} />
        ) : (
          <p role="status">{error || "Cargando fotografía…"}</p>
        )}
        {bubbles.length > 0 && (
          <div
            className={styles.bubbles}
            role="status"
            aria-live="polite"
            aria-label={`Punteos: ${bubbles.join(", ")}`}
          >
            {bubbles.map((s, i) => (
              <span key={i}>{s}</span>
            ))}
          </div>
        )}
      </div>
      <div className={styles.row}>
        <button
          type="button"
          className="secondary"
          onClick={() => setZoom(!zoom)}
          disabled={!url}
        >
          {zoom ? "Ver foto completa" : "Ampliar"}
        </button>
        <span className={styles.compact}>{photo?.label}</span>
        {error && (
          <button type="button" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        )}
      </div>
    </section>
  );
}
