"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import type { GalleryPhotoData } from "./gallery-photo";
import { UNIDENTIFIED_AUTHOR } from "../shared/photo-credit";
import styles from "./photo-viewer.module.css";

// Only display facts supplied by the authorized caller; private previews need no public metadata.
export type ViewerPhoto = Pick<GalleryPhotoData, "id" | "src" | "title"> &
  Partial<Omit<GalleryPhotoData, "id" | "src" | "title">> & {
    context?: string;
  };
type Selection = {
  photos: ViewerPhoto[];
  index: number;
  presentation: boolean;
  podium: boolean;
  playing: boolean;
};
export type PhotoViewerHandle = {
  openPodium: (photos: ViewerPhoto[], trigger: HTMLButtonElement) => void;
  open: (
    photos: ViewerPhoto[],
    index: number,
    trigger: HTMLButtonElement,
    presentation?: boolean,
  ) => void;
};
type Pan = { x: number; y: number };
const centered: Pan = { x: 0, y: 0 };
const subscribe = () => () => {};

export function PhotoViewer({ ref }: { ref: Ref<PhotoViewerHandle> }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [selected, setSelected] = useState<Selection | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pan>(centered);
  const [details, setDetails] = useState(false);
  const [media, setMedia] = useState<{
    src: string;
    failed: boolean;
    width?: number;
    height?: number;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const fullImage = useRef<HTMLImageElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const previousOverflow = useRef<string | null>(null);
  const titleId = useId();
  const detailsId = useId();
  const filmstrip = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    base: Pan;
    moved: boolean;
  } | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const photo = selected?.photos[selected.index];
  const failed = media?.src === photo?.src && media?.failed;
  const width =
    photo?.width ?? (media?.src === photo?.src ? media?.width : undefined);
  const height =
    photo?.height ?? (media?.src === photo?.src ? media?.height : undefined);
  const category =
    photo?.category === "color"
      ? "Color"
      : photo?.category === "bw"
        ? "Blanco y negro"
        : null;
  function cancelAdvance() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }
  function resetInspection() {
    setZoom(1);
    setPan(centered);
    setDetails(false);
    drag.current = null;
    lastTap.current = null;
  }
  useEffect(() => {
    if (!selected?.playing) return;
    timer.current = setTimeout(
      () => {
        resetInspection();
        setSelected((current) => {
          if (!current?.playing) return current;
          if (document.hidden) return { ...current, playing: false };
          const next = current.index + 1;
          return current.podium
            ? {
                ...current,
                index: Math.min(next, current.photos.length - 1),
                playing: next < current.photos.length - 1,
              }
            : { ...current, index: next % current.photos.length };
        });
      },
      selected.podium ? 1900 : 5000,
    );
    return cancelAdvance;
  }, [selected]);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function pauseWhenRequired() {
      if (!document.hidden && !motion.matches) return;
      cancelAdvance();
      setSelected((current) =>
        current?.playing ? { ...current, playing: false } : current,
      );
    }
    document.addEventListener("visibilitychange", pauseWhenRequired);
    motion.addEventListener("change", pauseWhenRequired);
    return () => {
      document.removeEventListener("visibilitychange", pauseWhenRequired);
      motion.removeEventListener("change", pauseWhenRequired);
    };
  }, []);
  useEffect(
    () => () => {
      if (previousOverflow.current !== null)
        document.body.style.overflow = previousOverflow.current;
    },
    [],
  );
  useEffect(() => {
    const resetGeometry = () => {
      setZoom(1);
      setPan(centered);
      drag.current = null;
    };
    window.addEventListener("resize", resetGeometry);
    return () => window.removeEventListener("resize", resetGeometry);
  }, []);
  useEffect(() => {
    const strip = filmstrip.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="true"]');
    if (strip && active)
      strip.scrollLeft =
        active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
  }, [selected]);
  function restore() {
    if (previousOverflow.current !== null) {
      document.body.style.overflow = previousOverflow.current;
      previousOverflow.current = null;
    }
  }
  function close() {
    cancelAdvance();
    resetInspection();
    setSelected(null);
    dialog.current?.close();
    restore();
    trigger.current?.focus({ preventScroll: true });
  }
  function select(index: number) {
    cancelAdvance();
    resetInspection();
    setSelected(
      (current) =>
        current && {
          ...current,
          index: current.podium
            ? Math.max(0, Math.min(index, current.photos.length - 1))
            : (index + current.photos.length) % current.photos.length,
          playing: current.podium ? false : current.playing,
        },
    );
  }
  function move(direction: number) {
    cancelAdvance();
    resetInspection();
    setSelected(
      (current) =>
        current && {
          ...current,
          index: current.podium
            ? Math.max(
                0,
                Math.min(current.index + direction, current.photos.length - 1),
              )
            : (current.index + direction + current.photos.length) %
              current.photos.length,
          playing: current.podium ? false : current.playing,
        },
    );
  }
  function open(
    photos: ViewerPhoto[],
    index: number,
    button: HTMLButtonElement,
    presentation = false,
    podium = false,
  ) {
    if (!photos[index]) return;
    trigger.current = button;
    cancelAdvance();
    resetInspection();
    setMedia(null);
    setSelected({
      photos: [...photos],
      index,
      presentation,
      podium,
      playing:
        (presentation || podium) &&
        photos.length > 1 &&
        !document.hidden &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    if (previousOverflow.current === null)
      previousOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
  }
  useImperativeHandle(ref, () => ({
    open,
    openPodium: (photos, button) => {
      const ordered = photos
        .filter(
          (p) => Number.isInteger(p.place) && p.place! >= 1 && p.place! <= 5,
        )
        .sort((a, b) => b.place! - a.place!);
      open(ordered, 0, button, false, true);
    },
  }));
  function constrain(position: Pan, factor: number): Pan {
    const image = fullImage.current,
      viewport = stage.current;
    if (!image || !viewport) return centered;
    const x = Math.max(
      0,
      (image.clientWidth * factor - viewport.clientWidth) / 2,
    );
    const y = Math.max(
      0,
      (image.clientHeight * factor - viewport.clientHeight) / 2,
    );
    return {
      x: Math.max(-x, Math.min(x, position.x)),
      y: Math.max(-y, Math.min(y, position.y)),
    };
  }
  function toggleZoom(point?: { x: number; y: number }) {
    if (
      failed ||
      selected?.presentation ||
      selected?.podium ||
      !fullImage.current
    )
      return;
    if (zoom > 1) {
      setZoom(1);
      setPan(centered);
      return;
    }
    const bounds = fullImage.current.getBoundingClientRect();
    setZoom(2.4);
    setPan(
      constrain(
        point
          ? {
              x: (bounds.x + bounds.width / 2 - point.x) * 1.4,
              y: (bounds.y + bounds.height / 2 - point.y) * 1.4,
            }
          : centered,
        2.4,
      ),
    );
  }
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (failed || selected?.presentation || event.button !== 0 || drag.current)
      return;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      base: pan,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const x = event.clientX - start.x,
      y = event.clientY - start.y;
    if (Math.abs(x) + Math.abs(y) <= 6 && !start.moved) return;
    start.moved = true;
    setPan(
      zoom > 1
        ? constrain({ x: start.base.x + x, y: start.base.y + y }, zoom)
        : { x, y },
    );
  }
  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    drag.current = null;
    const x = event.clientX - start.x,
      y = event.clientY - start.y;
    if (start.moved) {
      lastTap.current = null;
      if (zoom > 1) return;
      setPan(centered);
      if (y > 110 && y > Math.abs(x)) {
        close();
        return;
      }
      if (
        Math.abs(x) > 70 &&
        Math.abs(x) > Math.abs(y) &&
        (selected?.photos.length ?? 0) > 1
      )
        move(x < 0 ? 1 : -1);
      return;
    }
    const previous = lastTap.current;
    const now = performance.now();
    if (
      previous &&
      now - previous.time < 320 &&
      Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 32
    ) {
      lastTap.current = null;
      toggleZoom({ x: event.clientX, y: event.clientY });
    } else lastTap.current = { time: now, x: event.clientX, y: event.clientY };
  }
  if (!mounted) return null;
  return createPortal(
    <dialog
      ref={dialog}
      className={`${styles.viewer} ${selected?.presentation ? styles.presentation : ""} ${selected?.podium ? styles.podium : ""}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        close();
      }}
      onClose={(event) => {
        event.stopPropagation();
        if (!dialog.current?.open) {
          cancelAdvance();
          setSelected(null);
          restore();
          trigger.current?.focus({ preventScroll: true });
        }
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target !== event.currentTarget) return;
        const b = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < b.left ||
          event.clientX > b.right ||
          event.clientY < b.top ||
          event.clientY > b.bottom
        )
          close();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Tab") {
          const controls = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button:not(:disabled)",
            ),
          ].filter((button) => button.getClientRects().length > 0);
          const first = controls[0],
            last = controls.at(-1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
        if (
          selected &&
          selected.photos.length > 1 &&
          ["ArrowRight", "ArrowLeft"].includes(event.key)
        ) {
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      {photo && (
        <>
          {!failed && (
            <div
              className={styles.ambient}
              aria-hidden="true"
              style={{ backgroundImage: `url(${photo.src})` }}
            />
          )}
          <div className={styles.controls}>
            <button
              type="button"
              aria-label="Cerrar fotografía"
              onClick={close}
              autoFocus
            >
              × <span>Cerrar</span>
            </button>
            {selected && selected.photos.length > 1 && (
              <div className={styles.navigation}>
                <button
                  type="button"
                  aria-label="Foto anterior"
                  disabled={selected.podium && selected.index === 0}
                  onClick={() => move(-1)}
                >
                  ←
                </button>
                <span aria-live="polite">
                  {selected.index + 1} / {selected.photos.length}
                </span>
                <button
                  type="button"
                  aria-label="Foto siguiente"
                  disabled={
                    selected.podium &&
                    selected.index === selected.photos.length - 1
                  }
                  onClick={() => move(1)}
                >
                  →
                </button>
              </div>
            )}
            {selected?.podium && (
              <>
                <button
                  type="button"
                  disabled={
                    selected.photos.length < 2 ||
                    selected.index === selected.photos.length - 1
                  }
                  onClick={() => {
                    cancelAdvance();
                    setSelected(
                      (current) =>
                        current && { ...current, playing: !current.playing },
                    );
                  }}
                >
                  {selected.playing ? "Pausar podio" : "Reanudar podio"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cancelAdvance();
                    resetInspection();
                    setSelected(
                      (current) =>
                        current && {
                          ...current,
                          index: 0,
                          playing:
                            current.photos.length > 1 &&
                            !document.hidden &&
                            !matchMedia("(prefers-reduced-motion: reduce)")
                              .matches,
                        },
                    );
                  }}
                >
                  Repetir podio
                </button>
              </>
            )}
            {selected?.presentation && selected.photos.length > 1 ? (
              <button
                type="button"
                aria-label={
                  selected.playing
                    ? "Pausar presentación"
                    : "Reanudar presentación"
                }
                onClick={() => {
                  cancelAdvance();
                  setSelected(
                    (current) =>
                      current && { ...current, playing: !current.playing },
                  );
                }}
              >
                {selected.playing ? "Pausar" : "Reanudar"}
              </button>
            ) : (
              !selected?.presentation &&
              !selected?.podium && (
                <button
                  type="button"
                  disabled={Boolean(failed)}
                  aria-label={
                    zoom > 1 ? "Restablecer ampliación" : "Ampliar fotografía"
                  }
                  aria-pressed={zoom > 1}
                  onClick={() => toggleZoom()}
                >
                  {zoom > 1 ? "−" : "+"}{" "}
                  <span>{zoom > 1 ? "Restablecer" : "Ampliar"}</span>
                </button>
              )
            )}
          </div>
          <div className={styles.viewerPanel}>
            <div
              ref={stage}
              className={styles.fullImage}
              role="group"
              aria-label="Fotografía ampliada"
              data-zoom={zoom}
              onPointerDown={pointerDown}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              onPointerCancel={() => {
                drag.current = null;
                lastTap.current = null;
                if (zoom === 1) setPan(centered);
              }}
            >
              {selected?.podium && (
                <span className={styles.placeNumeral} aria-hidden="true">
                  {photo.place}
                </span>
              )}
              {failed ? (
                <p
                  className={styles.unavailable}
                  role="img"
                  aria-label={`${photo.title}: fotografía no disponible`}
                >
                  Fotografía no disponible
                </p>
              ) : (
                // Private URLs keep their existing authorization and bypass public image optimization.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={photo.src}
                  ref={fullImage}
                  className={styles.image}
                  src={photo.src}
                  alt={photo.alt ?? photo.title}
                  draggable={false}
                  style={
                    {
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    } as CSSProperties
                  }
                  onLoad={(event) =>
                    setMedia({
                      src: photo.src,
                      failed: false,
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    })
                  }
                  onError={() => {
                    setMedia({ src: photo.src, failed: true });
                    setZoom(1);
                    setPan(centered);
                  }}
                />
              )}
            </div>
            <div
              className={styles.viewerInfo}
              role="group"
              aria-label="Información de la fotografía"
              data-expanded={details}
            >
              {!selected?.presentation && !selected?.podium && (
                <button
                  type="button"
                  className={styles.sheetToggle}
                  aria-expanded={details}
                  aria-controls={detailsId}
                  onClick={() => setDetails((value) => !value)}
                >
                  {details ? "Ocultar detalles" : "Mostrar detalles"}
                  <span aria-hidden="true">⌃</span>
                </button>
              )}
              <p className={styles.eyebrow}>
                {photo.award
                  ? `${photo.award.label} · ${photo.award.seasonYear}`
                  : photo.place != null
                    ? `${photo.place}.º lugar${photo.division ? ` · División ${photo.division}` : ""}`
                    : (photo.context ??
                      (photo.division
                        ? `División ${photo.division}`
                        : "Fotografía"))}
              </p>
              <h2 id={titleId}>{photo.title}</h2>
              {selected?.podium && photo.demonstration && (
                <p className={styles.disclaimer}>
                  Podio de demostración · Puestos simulados.
                </p>
              )}
              {photo.author && (
                <p className={styles.author}>
                  {photo.author === UNIDENTIFIED_AUTHOR ? (
                    photo.author
                  ) : (
                    <>
                      Fotografía de <strong>{photo.author}</strong>
                    </>
                  )}
                </p>
              )}
              {!photo.author && photo.demonstration && (
                <p className={styles.author}>Autor: crédito pendiente</p>
              )}
              {!selected?.presentation && !selected?.podium && (
                <div id={detailsId} className={styles.details}>
                  <dl>
                    {category && (
                      <div>
                        <dt>Categoría</dt>
                        <dd>{category}</dd>
                      </div>
                    )}
                    {width && height ? (
                      <>
                        <div>
                          <dt>Tamaño</dt>
                          <dd>
                            {width} × {height} px
                          </dd>
                        </div>
                        <div>
                          <dt>Orientación</dt>
                          <dd>
                            {width === height
                              ? "Cuadrada"
                              : width > height
                                ? "Horizontal"
                                : "Vertical"}
                          </dd>
                        </div>
                      </>
                    ) : null}
                    {photo.settings?.aperture && (
                      <div>
                        <dt>Apertura</dt>
                        <dd>{photo.settings.aperture}</dd>
                      </div>
                    )}
                    {photo.settings?.shutter && (
                      <div>
                        <dt>Velocidad</dt>
                        <dd>{photo.settings.shutter}</dd>
                      </div>
                    )}
                    {(photo.settings?.iso ?? 0) > 0 && (
                      <div>
                        <dt>ISO</dt>
                        <dd>{photo.settings!.iso}</dd>
                      </div>
                    )}
                  </dl>
                  {photo.demonstration && (
                    <p className={styles.disclaimer}>
                      {photo.award
                        ? "Temporada, premio y crédito de demostración; no son resultados oficiales."
                        : "Título, división y ajustes simulados; no son los datos EXIF originales. Créditos de autor pendientes."}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
          {selected?.podium && (
            <div
              className={styles.rankScale}
              role="group"
              aria-label="Puestos del podio"
            >
              {[5, 4, 3, 2, 1].map((place) => {
                const index = selected.photos.findIndex(
                  (item) => item.place === place,
                );
                return (
                  <button
                    key={place}
                    type="button"
                    disabled={index < 0}
                    aria-label={`Ver ${place}.º lugar`}
                    aria-current={photo.place === place ? "true" : undefined}
                    onClick={() => select(index)}
                  >
                    {place}.º
                  </button>
                );
              })}
            </div>
          )}
          {!selected?.presentation &&
            !selected?.podium &&
            selected &&
            selected.photos.length > 1 && (
              <div
                ref={filmstrip}
                className={styles.filmstrip}
                role="group"
                aria-label="Miniaturas de la selección"
              >
                {selected.photos.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Ver ${item.title}`}
                    aria-current={index === selected.index ? "true" : undefined}
                    onClick={() => select(index)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.src}
                      alt=""
                      loading="lazy"
                      draggable={false}
                    />
                  </button>
                ))}
              </div>
            )}
        </>
      )}
    </dialog>,
    document.body,
  );
}
