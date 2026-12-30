"use client";

import styles from "./roster.module.css";

export type Invitation = { link: string; expiresAt: string };

export function formatExpiry(value: string | Date) {
  return new Intl.DateTimeFormat("es-GT", {
    timeZone: "America/Guatemala",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function IdentityVerification({ disabled }: { disabled: boolean }) {
  return (
    <label>
      Identidad confirmada
      <select name="verification" required defaultValue="" disabled={disabled}>
        <option value="" disabled>
          Selecciona cómo verificaste su identidad
        </option>
        <option value="whatsapp">Conversación habitual de WhatsApp</option>
        <option value="in_person">En persona</option>
      </select>
    </label>
  );
}

export function InvitationLink({
  invitation,
  onMessage,
}: {
  invitation: Invitation;
  onMessage: (message: string) => void;
}) {
  return (
    <section className={styles.invitation} aria-label="Invitación creada">
      <h2>Compartir en privado</h2>
      <label>
        Enlace de invitación
        <input
          value={invitation.link}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      </label>
      <p>Vence: {formatExpiry(invitation.expiresAt)} (Guatemala).</p>
      <p>
        Se muestra únicamente ahora. Crear otra invitación invalida la anterior.
      </p>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(invitation.link);
            onMessage("Enlace copiado.");
          } catch {
            onMessage("Selecciona y copia el enlace manualmente.");
          }
        }}
      >
        Copiar enlace
      </button>
    </section>
  );
}
