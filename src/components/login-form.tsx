"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ActionIcon } from "./action-icon";
import styles from "./login-form.module.css";

export function LoginForm({ returnTo = "/mi-cuenta" }: { returnTo?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    // Browsers may remember what was typed in a plain text field.
    setVisible(false);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await signIn("credentials", {
        username: form.get("username"),
        password: form.get("password"),
        redirect: false,
      });
      if (!result?.ok || result.error)
        setMessage(
          "No fue posible ingresar. Verifica tus datos o intenta más tarde.",
        );
      else {
        router.replace(returnTo);
        router.refresh();
      }
    } catch {
      setMessage("No fue posible conectar. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} className="stack">
      <label>
        Usuario
        <input
          name="username"
          required
          minLength={3}
          maxLength={32}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <div className={styles.password}>
        <label>
          Contraseña
          <input
            name="password"
            type={visible ? "text" : "password"}
            required
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={256}
          />
        </label>
        <button
          type="button"
          className={styles.toggle}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          onClick={() => setVisible(!visible)}
        >
          <ActionIcon name={visible ? "eyeOff" : "eye"} />
        </button>
      </div>
      <button disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
      <p role="alert">{message}</p>
      <p className="muted">
        ¿Olvidaste tus datos? Contacta a un administrador por tu conversación
        habitual de WhatsApp o en persona.
      </p>
    </form>
  );
}
