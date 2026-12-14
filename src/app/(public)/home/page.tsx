import { currentPublication } from "../../../modules/publishing/service";
import type { Metadata } from "next";
import { publicationMonth } from "../../../modules/publishing/presentation";
import Link from "next/link";
import { DemoContactForm } from "../../../components/demo-contact-form";
import { demoGallery, demoGalleryEnabled } from "../../../shared/demo-gallery";
import { GalleryHeading } from "../../../components/gallery-heading";
import { GalleryCollection } from "../../../components/gallery-collection";
import { GalleryEmptyState } from "../../../components/gallery-empty-state";
import galleryStyles from "../../../components/gallery-empty-state.module.css";
import { DivisionCards } from "./division-cards";
import { FeaturedPhotograph } from "./featured-photograph";
import { ActivityCarousel } from "./activity-carousel";
import { SiteBrand } from "../../../components/site-brand";
import styles from "./home.module.css";

export const metadata: Metadata = {
  title: "Inicio",
  openGraph: {
    title: "Club Fotográfico Quetzaltenango",
    description:
      "Fotografía, comunidad y encuentros en Quetzaltenango, Guatemala.",
    type: "website",
    locale: "es_GT",
    url: "/home",
    images: [
      {
        url: "/brand/club-social.png",
        width: 1200,
        height: 630,
        alt: "Club Fotográfico Quetzaltenango",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Club Fotográfico Quetzaltenango",
    description: "Fotografía y comunidad en Quetzaltenango, Guatemala.",
    images: ["/brand/club-social.png"],
  },
};

export const dynamic = "force-dynamic";
export default async function HomePage() {
  const publication = await currentPublication();
  const collection = publication?.photos ?? demoGallery();
  const photos = publication
    ? publication.photos.filter((photo) =>
        publication.coverIds.includes(photo.id),
      )
    : collection.slice(0, 7);
  const winner = publication?.photos.find((p) => p.id === publication.winnerId);
  return (
    <>
      <div className={styles.homeHero} data-home-hero>
        {publication ? (
          winner ? (
            <FeaturedPhotograph
              key={publication.id}
              published={{
                src: winner.src,
                width: winner.width,
                height: winner.height,
                author: winner.author,
                title: winner.title,
                theme: winner.theme,
                alt: winner.alt,
                month: publicationMonth(publication),
              }}
            />
          ) : (
            <section
              id="foto-del-mes"
              className={`container ${styles.emptyFeature}`}
            >
              <h1>Foto del mes</h1>
              <p>Sin Foto del mes registrada para este evento.</p>
            </section>
          )
        ) : (
          <FeaturedPhotograph />
        )}
      </div>
      <section
        id="sobre-nosotros"
        className={`container ${styles.about}`}
        aria-labelledby="about-title"
      >
        <div className={styles.aboutCopy}>
          <p className="eyebrow">Sobre nosotros</p>
          <h2 id="about-title">
            Distintas miradas. <em>Una misma pasión.</em>
          </h2>
          <p>
            Club fotográfico de Quetzaltenango sin fines de lucro que reúne
            amantes de la fotografía y realiza diversas actividades
            fotográficas.
          </p>
          <ul className={styles.activities} aria-label="Actividades del club">
            {[
              "Talleres",
              "Charlas",
              "Tours",
              "Concursos",
              "Eventos benéficos",
              "Exposiciones",
            ].map((activity) => (
              <li key={activity}>{activity}</li>
            ))}
          </ul>
        </div>
        <section
          id="ganadores-del-mes"
          className={styles.winners}
          aria-labelledby="honor-title"
        >
          <span
            id="cuadro-honor"
            className={styles.anchorAlias}
            aria-hidden="true"
          />
          <div className={styles.sectionHeading}>
            <div>
              <p className="eyebrow">El reconocimiento a una mirada</p>
              <h3 id="honor-title">
                Ganadores <em>del mes</em>
              </h3>
            </div>
            <p>
              Los cinco primeros lugares
              <br />
              de cada división.
            </p>
          </div>
          {!publication && collection.length > 0 && (
            <p className={styles.demoNote}>
              Ganadores de demostración · Puestos y títulos simulados; créditos
              de autor pendientes.
            </p>
          )}
          <DivisionCards photos={collection} />
        </section>
      </section>
      <section
        id="galeria"
        className={styles.gallery}
        aria-labelledby="gallery-title"
      >
        <div className={`container ${styles.section}`}>
          <div className={styles.sectionHeading}>
            <div>
              <GalleryHeading id="gallery-title" />
            </div>
            <p>
              Un espacio para todas
              <br />
              las imágenes del salón.
            </p>
          </div>
          {photos.length ? (
            <>
              <GalleryCollection photos={photos} compact />
              <p className={styles.galleryAction}>
                <Link className={galleryStyles.link} href="/galeria">
                  Ver galería <span aria-hidden="true">↗</span>
                </Link>
              </p>
            </>
          ) : (
            <>
              <div className={styles.galleryMosaic} aria-hidden="true">
                {Array.from({ length: 7 }, (_, index) => (
                  <div key={index} />
                ))}
              </div>
              <GalleryEmptyState>
                <Link className={galleryStyles.link} href="/galeria">
                  Ver galería <span aria-hidden="true">↗</span>
                </Link>
              </GalleryEmptyState>
            </>
          )}
        </div>
      </section>

      <section className={styles.community} aria-labelledby="community-title">
        <div className={`container ${styles.sectionHeading}`}>
          <div>
            <p className="eyebrow">Momentos del club</p>
            <h2 id="community-title">
              Nuestra <em>comunidad</em>
            </h2>
          </div>
        </div>
        <ActivityCarousel />
        <div className={`container ${styles.contactGrid}`}>
          <div className={styles.contactBrand}>
            <SiteBrand />
            <p>Un espacio para nuestra mirada.</p>
          </div>
          <section
            id="contacto"
            className={styles.contact}
            aria-labelledby="contact-title"
          >
            {demoGalleryEnabled() ? (
              <DemoContactForm />
            ) : (
              <div className={styles.contactPending}>
                <p className="eyebrow">Quetzaltenango, Guatemala</p>
                <h3 id="contact-title">Sigamos en contacto.</h3>
                <p>
                  El canal de contacto del club estará disponible próximamente.
                </p>
                <p>Nos dará gusto conocerte.</p>
              </div>
            )}
          </section>{" "}
        </div>
      </section>
    </>
  );
}
