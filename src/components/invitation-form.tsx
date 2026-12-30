"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { post } from "./api";

export function InvitationForm({
  purpose,
}: {
  purpose: "activation" | "recovery" | "admin";
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirmation")) {
      setMessage("Las contraseñas no coinciden.");
      setBusy(false);
      return;
    }
    try {
      await post("/api/invitaciones", {
        purpose,
        token: window.location.hash.slice(1),
        username: form.get("username"),
        password,
      });
      window.history.replaceState(null, "", window.location.pathname);
      setDone(true);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "No fue posible guardar.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (done)
    return (
      <div role="status">
        <p>
          {purpose === "recovery"
            ? "Contraseña actualizada."
            : "Cuenta activada."}
        </p>
        <Link href="/ingresar">Ingresar a mi cuenta</Link>
      </div>
    );
  return (
    <form onSubmit={submit} className="stack">
      {purpose !== "recovery" && (
        <div>
          <label>
            Usuario
            <input
              name="username"
              required
              minLength={3}
              maxLength={32}
              pattern="[A-Za-z0-9_.\-]+"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="invitation-username-help"
            />
          </label>
          <small id="invitation-username-help">
            Entre 3 y 32 letras, números, puntos, guiones o guiones bajos.
          </small>
        </div>
      )}
      <div>
        <label>
          Contraseña
          <input
            name="password"
            type="password"
            required
            minLength={purpose === "admin" ? 15 : 8}
            maxLength={256}
            autoComplete="new-password"
            aria-describedby="invitation-password-help"
          />
        </label>
        <small id="invitation-password-help">
          {purpose === "admin"
            ? "Al menos 15 caracteres. Puedes usar una frase."
            : "Al menos 8 caracteres, con un número y un carácter especial."}
          {purpose === "recovery" &&
            " Si administras el sitio, al menos 15 caracteres."}
        </small>
      </div>
      <label>
        Confirmar contraseña
        <input
          name="confirmation"
          type="password"
          required
          maxLength={256}
          autoComplete="new-password"
        />
      </label>
      <button disabled={busy}>
        {busy
          ? "Guardando…"
          : purpose === "recovery"
            ? "Guardar contraseña"
            : "Activar cuenta"}
      </button>
      <p role="alert">{message}</p>
      <p className="muted">
        Si la invitación venció, solicita una nueva al administrador. Abrirla no
        la consume.
      </p>
    </form>
  );
}
