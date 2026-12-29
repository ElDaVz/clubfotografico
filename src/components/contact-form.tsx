"use client";

import { useState } from "react";
import styles from "./contact-form.module.css";

export function ContactForm({ enabled }: { enabled: boolean }) {
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  if (!enabled)
    return (
      <div className={styles.form}>
        <p className="eyebrow">Quetzaltenango, Guatemala</p>
        <h3 id="contact-title">Sigamos en contacto.</h3>
        <p>El formulario no está disponible en este momento.</p>
      </div>
    );

  return (
    <form
      method="post"
      className={styles.form}
      aria-labelledby="contact-title"
      onChange={() => setStatus("")}
      onSubmit={async (event) => {
        event.preventDefault();
        if (sending) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        setSending(true);
        setStatus("");
        try {
          const response = await fetch("/api/contact", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: data.get("email"),
              phone: data.get("phone"),
              website: data.get("website"),
            }),
          });
          const result = (await response.json()) as { error?: string };
          if (!response.ok) throw new Error(result.error);
          form.reset();
          setStatus(
            "Gracias. Recibimos tu mensaje y nos pondremos en contacto.",
          );
        } catch (error) {
          setStatus(
            error instanceof Error && error.message
              ? error.message
              : "No se pudo enviar tu mensaje. Intenta más tarde.",
          );
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="eyebrow">Quetzaltenango, Guatemala</p>
      <h3 id="contact-title">Sigamos en contacto.</h3>
      <p>Nos dará gusto conocer tu interés por el club.</p>
      <p id="contact-data-note" className={styles.note}>
        Usaremos tus datos únicamente para responderte.
      </p>
      <label htmlFor="contact-email">Correo electrónico</label>
      <input
        id="contact-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="tucorreo@ejemplo.com"
        required
        maxLength={320}
        aria-describedby="contact-data-note"
      />
      <label htmlFor="contact-phone">Número de teléfono (opcional)</label>
      <input
        id="contact-phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="+502 1234 5678"
        maxLength={40}
      />
      <label className={styles.trap} aria-hidden="true">
        Sitio web
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <button type="submit" disabled={sending}>
        {sending ? "Enviando…" : "Enviar mensaje"}{" "}
        <span aria-hidden="true">↗</span>
      </button>
      <p role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
