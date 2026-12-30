"use client";

import Image from "next/image";
import { useState } from "react";
import styles from "./gallery-collection.module.css";

export type GalleryPhotoData = {
  id: string;
  src: string;
  /** Smaller copy for pages; `src` opens when the photograph is enlarged. */
  light?: string;
  /** Tiny embedded image shown until the light copy arrives. */
  blur?: string;
  title: string;
  alt: string;
  width: number;
  height: number;
  division: string;
  author?: string;
  category?: string;
  place?: number | null;
  award?: { label: string; seasonYear: number };
  demonstration?: boolean;
  settings: { aperture: string; shutter: string; iso: number };
};

export function GalleryPhoto({ photo }: { photo: GalleryPhotoData }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <div
      className={styles.unavailable}
      style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
      role="img"
      aria-label={`${photo.title}: fotografía no disponible`}
    >
      Fotografía no disponible
    </div>
  ) : (
    <Image
      className={styles.image}
      src={photo.light ?? photo.src}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      placeholder={photo.blur ? "blur" : "empty"}
      blurDataURL={photo.blur}
      unoptimized
      onError={() => setFailed(true)}
    />
  );
}
