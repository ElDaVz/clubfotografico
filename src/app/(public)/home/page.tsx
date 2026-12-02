import type { Metadata } from "next";
import { FeaturedPhotograph } from "./featured-photograph";
import styles from "./home.module.css";

export const metadata: Metadata = { title: "Galería del club" };

export default function HomePage() {
  return (
    <>
      <section
        id="inicio"
        className={`container ${styles.introduction}`}
        aria-labelledby="home-title"
      >
        <p className="eyebrow">Quetzaltenango · Una mirada del club</p>
        <h1 id="home-title">
          <span>Revelando</span> <em>miradas.</em>
        </h1>
        <p className={styles.introductionCopy}>
          Club fotográfico Quetzaltenango sin fines de lucro que reúne amantes de la fotografía.
          Distintas miradas, una misma pasión.
        </p>
        <a className={styles.introductionLink} href="#foto-del-mes">
          Ver foto del mes <span aria-hidden="true">↓</span>
        </a>
      </section>
      
      <FeaturedPhotograph />

      <section
        id="sobre-nosotros"
        className={`container ${styles.about}`}
        aria-labelledby="about-title"
      >
        <div className={styles.aboutHeading}>
          <p className="eyebrow">Sobre nosotros</p>
          <h2 id="about-title">
            Distintas miradas.
            <br />
            <em>Una misma pasión.</em>
          </h2>
          <span className={styles.aboutLocation}>
            Quetzaltenango, Guatemala
          </span>
        </div>
        <div className={styles.aboutCopy}>
          <p>
            Asociación sin fines de lucro que reúne amantes de la fotografía y
            realiza diversas actividades fotográficas (talleres, charlas, tours,
            concursos, eventos benéficos, exposiciones, etc.)
          </p>
          <a className={styles.textLink} href="#contacto">
            Sigamos en contacto <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>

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
            <h2 id="honor-title">Ganadores del mes</h2>
          </div>
          <p>
            Los tres primeros lugares
            <br />
            de cada división.
          </p>
        </div>
        <div className={styles.divisions}>
          {(["Master", "A", "B", "C"] as const).map((division) => (
            <article
              className={styles.division}
              key={division}
              aria-label={`División ${division}`}
            >
              <div className={styles.divisionLabel}>
                <span>División</span>
                <h3>{division}</h3>
              </div>
              <p>
                Los primeros lugares aparecerán aquí cuando se publiquen los
                resultados.
              </p>
              <span className={styles.pending}>Sin resultados publicados</span>
            </article>
          ))}
        </div>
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
              <h2 id="gallery-title">Galería del mes</h2>
            </div>
            <p>
              Un espacio para todas
              <br />
              las imágenes del salón.
            </p>
          </div>
          <div className={styles.galleryEmpty}>
            <span className={styles.emptyMarker} aria-hidden="true">
              [ &nbsp; ]
            </span>
            <h3>La galería está por comenzar.</h3>
            <p>
              Después de la publicación de cada salón, aquí podrás recorrer
              todas sus fotografías, más allá de los premios.
            </p>
            <span className={styles.pending}>
              Aún no hay un salón publicado
            </span>
          </div>
        </div>
      </section>

      <section
        id="contacto"
        className={styles.contact}
        aria-labelledby="contact-title"
      >
        <div className={`container ${styles.contactContent}`}>
          <p className="eyebrow">Seamos parte de la conversación</p>
          <h2 id="contact-title">
            ¿Compartes nuestra
            <br />
            <em>pasión por la fotografía?</em>
          </h2>
          <p>El canal de contacto del club estará disponible próximamente.</p>
          <span className={styles.contactNote}>Nos dará gusto conocerte.</span>
        </div>
      </section>
    </>
  );
}
