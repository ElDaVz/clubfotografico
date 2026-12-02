import type { ReactNode } from "react";
import styles from "./gallery-empty-state.module.css";

export function GalleryEmptyState({
  headingAs: Heading = "h3",
  children,
}: {
  headingAs?: "h2" | "h3";
  children?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <Heading>La galería está por comenzar.</Heading>
      <p>
        Después de la publicación de cada salón, aquí podrás recorrer todas sus
        fotografías, más allá de los premios.
      </p>
      <p className={styles.status}>Aún no hay un salón publicado</p>
      {children}
    </div>
  );
}
