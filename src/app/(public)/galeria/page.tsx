import { currentPublication } from "../../../modules/publishing/service";
import type { Metadata } from "next";
import Link from "next/link";
import { demoGallery } from "../../../shared/demo-gallery";
import { GalleryCollection } from "../../../components/gallery-collection";
import { GalleryEmptyState } from "../../../components/gallery-empty-state";
import galleryStyles from "../../../components/gallery-empty-state.module.css";
import styles from "./gallery.module.css";

export const metadata: Metadata = { title: "Galería del mes" };

export const dynamic = "force-dynamic";
export default async function GalleryPage() {
  const publication = await currentPublication();
  const photos = publication?.photos ?? demoGallery();
  return (
    <div className={`container ${styles.gallery}`}>
      <Link className={styles.back} href="/home#galeria">
        ← Volver al inicio
      </Link>
      <header className={styles.heading}>
        <p className="eyebrow">Cada fotografía cuenta</p>
        <h1>
          Galería <em>del mes</em>
        </h1>
        <p>
          {publication
            ? `${publication.title} · Liga ${publication.seasonYear} · Jornada ${publication.jornada}`
            : "Un espacio para todas las imágenes del salón."}
        </p>
      </header>
      <section
        className={photos.length ? undefined : styles.empty}
        aria-label="Fotografías del mes"
      >
        {photos.length ? (
          <GalleryCollection photos={photos} />
        ) : (
          <GalleryEmptyState headingAs="h2">
            <Link className={galleryStyles.link} href="/home#foto-del-mes">
              Ver foto del mes <span aria-hidden="true">↗</span>
            </Link>
          </GalleryEmptyState>
        )}
      </section>
    </div>
  );
}
