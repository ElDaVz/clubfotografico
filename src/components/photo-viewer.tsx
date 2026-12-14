"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { GalleryPhoto, type GalleryPhotoData } from "./gallery-photo";
import styles from "./gallery-collection.module.css";

type Selection = {
  photos: GalleryPhotoData[];
  index: number;
  presentation: boolean;
  playing: boolean;
};
type OpenViewer = (
  photos: GalleryPhotoData[],
  index: number,
  trigger: HTMLButtonElement,
  presentation?: boolean,
) => void;

export type PhotoViewerHandle = { open: OpenViewer };

export function PhotoViewer({ ref }: { ref: Ref<PhotoViewerHandle> }) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const previousOverflow = useRef<string | null>(null);
  const titleId = useId();
  const filmstrip = useRef<HTMLDivElement>(null);
  const photo = selected?.photos[selected.index];
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function cancelAdvance() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }
  useEffect(() => {
    if (!selected?.playing) return;
    timer.current = setTimeout(() => {
      setSelected((current) => {
        if (!current?.playing) return current;
        if (document.hidden) return { ...current, playing: false };
        return {
          ...current,
          index: (current.index + 1) % current.photos.length,
        };
      });
    }, 5000);
    return cancelAdvance;
  }, [selected]);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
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
  function restore() {
    if (previousOverflow.current !== null) {
      document.body.style.overflow = previousOverflow.current;
      previousOverflow.current = null;
    }
  }
  useEffect(
    () => () => {
      if (previousOverflow.current !== null)
        document.body.style.overflow = previousOverflow.current;
    },
    [],
  );
  useEffect(() => {
    const strip = filmstrip.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="true"]');
    if (strip && active)
      strip.scrollLeft =
        active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
  }, [selected]);
  function close() {
    cancelAdvance();
    setSelected(null);
    dialog.current?.close();
    restore();
    trigger.current?.focus({ preventScroll: true });
  }
  function move(direction: number) {
    cancelAdvance();
    setSelected((current) =>
      current === null
        ? null
        : {
            ...current,
            index:
              (current.index + direction + current.photos.length) %
              current.photos.length,
          },
    );
  }
  function open(
    photos: GalleryPhotoData[],
    index: number,
    button: HTMLButtonElement,
    presentation = false,
  ) {
    if (!photos[index]) return;
    trigger.current = button;
    cancelAdvance();
    setSelected({
      photos: [...photos],
      index,
      presentation,
      playing:
        presentation &&
        photos.length > 1 &&
        !document.hidden &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    if (previousOverflow.current === null)
      previousOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
  }
  useImperativeHandle(ref, () => ({ open }));
  return (
    <>
      <dialog
        ref={dialog}
        className={`${styles.viewer} ${selected?.presentation ? styles.presentation : ""}`}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => {
          if (dialog.current?.open) return;
          cancelAdvance();
          setSelected(null);
          restore();
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            close();
        }}
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            const controls =
              event.currentTarget.querySelectorAll<HTMLButtonElement>("button");
            const first = controls[0];
            const last = controls[controls.length - 1];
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
            (event.key === "ArrowRight" || event.key === "ArrowLeft")
          ) {
            event.preventDefault();
            move(event.key === "ArrowRight" ? 1 : -1);
          }
        }}
      >
        <div className={styles.controls}>
          {selected?.presentation && selected.photos.length > 1 && (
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
          )}
          {selected && selected.photos.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Foto anterior"
                onClick={() => move(-1)}
              >
                ←
              </button>
              <span>
                {selected.index + 1} / {selected.photos.length}
              </span>
              <button
                type="button"
                aria-label="Foto siguiente"
                onClick={() => move(1)}
              >
                →
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Cerrar fotografía"
            onClick={close}
            autoFocus
          >
            ×
          </button>
        </div>
        {photo && (
          <div
            className={`${styles.viewerPanel} ${selected?.presentation ? styles.presentationPanel : ""}`}
          >
            <div
              className={styles.fullImage}
              role="group"
              aria-label="Fotografía ampliada"
            >
              <GalleryPhoto key={photo.id} photo={photo} />
            </div>
            <div
              className={styles.viewerInfo}
              role="group"
              aria-label="Información de la fotografía"
            >
              <h2 id={titleId}>{photo.title}</h2>
              {photo.place != null && (
                <p>
                  {photo.place}.º lugar · División {photo.division}
                </p>
              )}
              {selected?.presentation ? (
                <p>
                  {photo.author
                    ? `División ${photo.division} · ${photo.author}`
                    : `División de muestra: ${photo.division} · Autor: crédito pendiente`}
                </p>
              ) : (
                <>
                  <p>
                    {photo.category === "color" ? "Color" : "Blanco y negro"} ·{" "}
                    {photo.width} × {photo.height} px
                  </p>
                  <p>
                    {photo.author
                      ? `División ${photo.division} · ${photo.author}`
                      : `División de muestra: ${photo.division} · Autor: crédito pendiente`}
                  </p>
                  <dl className={styles.settings}>
                    {photo.settings.aperture && (
                      <div>
                        <dt>Apertura</dt>
                        <dd>{photo.settings.aperture}</dd>
                      </div>
                    )}
                    {photo.settings.shutter && (
                      <div>
                        <dt>Velocidad</dt>
                        <dd>{photo.settings.shutter}</dd>
                      </div>
                    )}
                    {photo.settings.iso > 0 && (
                      <div>
                        <dt>ISO</dt>
                        <dd>{photo.settings.iso}</dd>
                      </div>
                    )}
                  </dl>
                  {!photo.author && (
                    <p className={styles.disclaimer}>
                      Título, división y ajustes simulados; no son los datos
                      EXIF originales.
                    </p>
                  )}
                </>
              )}
              {!selected?.presentation &&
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
                        aria-current={
                          selected.index === index ? "true" : undefined
                        }
                        onClick={() =>
                          setSelected(
                            (current) => current && { ...current, index },
                          )
                        }
                      >
                        <span aria-hidden="true">
                          <GalleryPhoto photo={item} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
