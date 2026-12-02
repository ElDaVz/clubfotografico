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

type Selection = { photos: GalleryPhotoData[]; index: number };
type OpenViewer = (
  photos: GalleryPhotoData[],
  index: number,
  trigger: HTMLButtonElement,
) => void;

export type PhotoViewerHandle = { open: OpenViewer };

export function PhotoViewer({
  ref,
  winners = false,
}: {
  ref: Ref<PhotoViewerHandle>;
  winners?: boolean;
}) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const previousOverflow = useRef<string | null>(null);
  const titleId = useId();
  const photo = selected?.photos[selected.index];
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
  function close() {
    dialog.current?.close();
    restore();
    trigger.current?.focus({ preventScroll: true });
  }
  function move(direction: number) {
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
  ) {
    if (!photos[index]) return;
    trigger.current = button;
    setSelected({ photos, index });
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
        className={styles.viewer}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => {
          if (dialog.current?.open) return;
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
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            move(event.key === "ArrowRight" ? 1 : -1);
          }
        }}
      >
        <div className={styles.controls}>
          <button
            type="button"
            aria-label="Foto anterior"
            onClick={() => move(-1)}
          >
            ←
          </button>
          <span>
            {selected === null
              ? ""
              : `${selected.index + 1} / ${selected.photos.length}`}
          </span>
          <button
            type="button"
            aria-label="Foto siguiente"
            onClick={() => move(1)}
          >
            →
          </button>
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
          <>
            <div className={styles.fullImage}>
              <GalleryPhoto key={photo.id} photo={photo} />
            </div>
            <h2 id={titleId}>{photo.title}</h2>
            {winners ? (
              <>
                <p>
                  {selected!.index + 1}.º lugar · División {photo.division}
                </p>
                <p className={styles.disclaimer}>
                  Premiación y título de muestra · Crédito de autor pendiente
                </p>
              </>
            ) : (
              <>
                <p>
                  Blanco y negro · {photo.width} × {photo.height} px
                </p>
                <p>
                  División de muestra: {photo.division} · Autor: crédito
                  pendiente
                </p>
                <dl className={styles.settings}>
                  <div>
                    <dt>Apertura</dt>
                    <dd>{photo.settings.aperture}</dd>
                  </div>
                  <div>
                    <dt>Velocidad</dt>
                    <dd>{photo.settings.shutter}</dd>
                  </div>
                  <div>
                    <dt>ISO</dt>
                    <dd>{photo.settings.iso}</dd>
                  </div>
                </dl>
                <p className={styles.disclaimer}>
                  Título, división y ajustes simulados; no son los datos EXIF
                  originales.
                </p>
              </>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
