"use client";

import Image from "next/image";
import { useState } from "react";
import styles from "./gallery-collection.module.css";

export type GalleryPhotoData = {
  id: string;
  src: string;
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
      src={photo.src}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      unoptimized
      onError={() => setFailed(true)}
    />
  );
}
