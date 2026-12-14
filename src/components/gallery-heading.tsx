import styles from "./gallery-heading.module.css";

export function GalleryHeading({
  as: Heading = "h2",
  id,
}: {
  as?: "h1" | "h2";
  id?: string;
}) {
  return (
    <>
      <p className={`eyebrow ${styles.eyebrow}`}>Cada fotografía cuenta</p>
      <Heading id={id} className={styles.title}>
        Galería <em>del mes</em>
      </Heading>
    </>
  );
}
