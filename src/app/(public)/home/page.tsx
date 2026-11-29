import type { Metadata } from "next";
import styles from "./home.module.css";

export const metadata: Metadata = { title: "Galería del club" };

export default function HomePage() {
  return (
    <>
      <section
        id="foto-del-mes"
        className={styles.hero}
        aria-labelledby="home-title"
      >
        <div className={`container ${styles.heroGrid}`}>
          <div className={styles.heroCopy}>
            <p className="eyebrow">Club Fotográfico Quetzaltenango</p>
            <h1 id="home-title">
              Una forma de ver.
              <br />
              <em>
                Un lugar para
                <br />
                compartir.
              </em>
            </h1>
            <p className={styles.introduction}>
              La fotografía nos reúne en Quetzaltenango. Este es el espacio de
              nuestras imágenes, nuestros encuentros y las miradas que hacen
              comunidad.
            </p>
            <a className={styles.textLink} href="#sobre-nosotros">
              Conoce al club <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className={styles.feature}>
            <div className={styles.featureHeader}>
              <span className="eyebrow">Foto del mes</span>
              <span className={styles.edition}>Salón mensual</span>
            </div>
            <div className={styles.emptyFrame}>
              <span className={styles.frameLabel}>
                Una mirada por descubrir
              </span>
              <span className={styles.frameLine} aria-hidden="true" />
              <h2>
                La próxima imagen
                <br />
                tendrá su lugar aquí.
              </h2>
              <p>Aún no hay una Foto del Mes publicada.</p>
            </div>
            <p className={styles.featureCaption}>
              Cada encuentro, una nueva mirada.
            </p>
          </div>
        </div>
        <div className={`container ${styles.heroFootnote}`}>
          <span>El último martes de cada mes</span>
          <span>Master · A · B · C</span>
        </div>
      </section>

      <section
        id="cuadro-honor"
        className={`container ${styles.section}`}
        aria-labelledby="honor-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className="eyebrow">El reconocimiento a una mirada</p>
            <h2 id="honor-title">Cuadro de honor</h2>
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
            Somos el Club Fotográfico Quetzaltenango: una comunidad que se
            encuentra alrededor de la fotografía.
          </p>
          <p>
            El último martes de cada mes celebramos nuestra competencia. Las
            divisiones Master, A, B y C reúnen a los socios en un mismo espacio
            para compartir su trabajo. Los nuevos integrantes comienzan en la
            división C.
          </p>
          <a className={styles.textLink} href="#contacto">
            Sigamos en contacto <span aria-hidden="true">↗</span>
          </a>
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
