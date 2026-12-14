import { HeroTitle } from "./hero-title";
import styles from "./hero-introduction.module.css";

export function HeroIntroduction() {
  return (
    <section id="inicio" className={styles.hero} aria-labelledby="home-title">
      <HeroTitle />
      <p className={styles.copy}>
        Club fotográfico Quetzaltenango sin fines de lucro que reúne amantes de
        la fotografía.
      </p>
    </section>
  );
}
