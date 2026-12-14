import { currentPublication } from "../../../modules/publishing/service";
import type { Metadata } from "next";
import Link from "next/link";
import { DemoContactForm } from "../../../components/demo-contact-form";
import { demoGallery, demoGalleryEnabled } from "../../../shared/demo-gallery";
import { GalleryCollection } from "../../../components/gallery-collection";
import { GalleryEmptyState } from "../../../components/gallery-empty-state";
import galleryStyles from "../../../components/gallery-empty-state.module.css";
import { DivisionCards } from "./division-cards";
import { FeaturedPhotograph } from "./featured-photograph";
import { HeroIntroduction } from "./hero-introduction";
import styles from "./home.module.css";

export const metadata: Metadata = { title: "Galería del club" };

export const dynamic = "force-dynamic";
export default async function HomePage() {
  const publication = await currentPublication();
  const collection = publication?.photos ?? demoGallery();
  const photos = publication
    ? publication.coverIds.flatMap((id) =>
        publication.photos.filter((p) => p.id === id),
      )
    : collection.slice(0, 7);
  const winner = publication?.photos.find((p) => p.id === publication.winnerId);
  return (
    <>
      <HeroIntroduction />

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
              month: new Intl.DateTimeFormat("es-GT", {
                month: "long",
                year: "numeric",
                timeZone: "America/Guatemala",
              }).format(new Date(publication.date)),
            }}
          />
        ) : (
          <section id="foto-del-mes" className="container">
            <h2>Foto del mes</h2>
            <p>Sin Foto del mes registrada para este evento.</p>
          </section>
        )
      ) : (
        <FeaturedPhotograph />
      )}

      <section
        id="ganadores-del-mes"
        className={`container ${styles.section}`}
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
            <h2 id="honor-title">
              Ganadores <em>del mes</em>
            </h2>
          </div>
          <p>
            Los cinco primeros lugares
            <br />
            de cada división.
          </p>
        </div>
        {!publication && collection.length > 0 && (
          <p className={styles.demoNote}>
            Ganadores de demostración · Puestos y títulos simulados; créditos de
            autor pendientes.
          </p>
        )}
        <DivisionCards photos={collection} />
      </section>

      <section
        id="galeria"
        className={styles.gallery}
        aria-labelledby="gallery-title"
      >
        <div className={`container ${styles.section}`}>
          <div className={styles.sectionHeading}>
            <div>
              <p className="eyebrow">Cada fotografía cuenta</p>
              <h2 id="gallery-title">
                Galería <em>del mes</em>
              </h2>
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

      <section
        id="sobre-nosotros"
        className={`container ${styles.closing}`}
        aria-labelledby="about-title"
      >
        <div className={styles.about}>
          <div className={styles.aboutHeading}>
            <p className="eyebrow">Sobre nosotros</p>
            <h2 id="about-title">
              Distintas miradas.
              <br />
              <em>Una misma pasión.</em>
            </h2>
          </div>
          <div className={styles.aboutCopy}>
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
            <a className={styles.textLink} href="#contacto">
              Sigamos en contacto <span aria-hidden="true">↗</span>
            </a>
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
          </section>
        </div>
      </section>
    </>
  );
}
