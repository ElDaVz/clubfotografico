"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

export function LoginForm({ returnTo = "/mi-cuenta" }: { returnTo?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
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
      <label>
        Contraseña
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          maxLength={256}
        />
      </label>
      <button disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
      <p role="alert">{message}</p>
      <p className="muted">
        ¿Olvidaste tus datos? Contacta a un administrador por tu conversación
        habitual de WhatsApp o en persona.
      </p>
    </form>
  );
}
