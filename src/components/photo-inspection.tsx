"use client";

import { useRef, type ReactNode } from "react";
import {
  PhotoViewer,
  type PhotoViewerHandle,
  type ViewerPhoto,
} from "./photo-viewer";
import styles from "./photo-viewer.module.css";

export function PhotoInspection({
  photo,
  children,
}: {
  photo: ViewerPhoto;
  children?: ReactNode;
}) {
  const viewer = useRef<PhotoViewerHandle>(null);
  return (
    <>
      <button
        type="button"
        className={styles.inspection}
        aria-label={`Ampliar ${photo.title}`}
        aria-haspopup="dialog"
        onClick={(event) =>
          viewer.current?.open([photo], 0, event.currentTarget)
        }
      >
        {children ?? "Ver fotografía"}
      </button>
      <PhotoViewer ref={viewer} />
    </>
  );
}
