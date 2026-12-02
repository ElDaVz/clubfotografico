"use client";

import { useState } from "react";
import styles from "./demo-contact-form.module.css";

export function DemoContactForm() {
  const [checked, setChecked] = useState(false);
  return (
    <form
      className={styles.form}
      aria-labelledby="contact-title"
      onChange={() => setChecked(false)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
      }}
    >
      <p className="eyebrow">Quetzaltenango, Guatemala</p>
      <h3 id="contact-title">Sigamos en contacto.</h3>
      <p>Nos dará gusto conocer tu interés por el club.</p>
      <p id="contact-demo-note" className={styles.note}>
        Demostración: este formulario no envía ni guarda tus datos.
      </p>
      <label htmlFor="contact-email">Correo electrónico</label>
      <input
        id="contact-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="tucorreo@ejemplo.com"
        required
        aria-describedby="contact-demo-note"
      />
      <label htmlFor="contact-phone">Número de teléfono (opcional)</label>
      <input
        id="contact-phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="+502 1234 5678"
      />
      <button
        type="button"
        onClick={(event) => event.currentTarget.form?.requestSubmit()}
      >
        Probar formulario <span aria-hidden="true">↗</span>
      </button>
      <p role="status">
        {checked ? "Formulario válido. Esta demostración no envía datos." : ""}
      </p>
    </form>
  );
}
