"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoginForm } from "./login-form";
import { judgingRequest } from "./judging-shared";
export function ClubLogin({ returnTo }: { returnTo: string }) {
  const [judge, setJudge] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await judgingRequest(
        "/api/judging/login",
        Object.fromEntries(form),
      );
      router.replace(`/juez/${result.assignmentId}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No fue posible ingresar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="toolbar">
        <button
          type="button"
          className={!judge ? undefined : "secondary"}
          aria-pressed={!judge}
          onClick={() => setJudge(false)}
        >
          Soy socio
        </button>
        <button
          type="button"
          className={judge ? undefined : "secondary"}
          aria-pressed={judge}
          onClick={() => setJudge(true)}
        >
          Soy juez
        </button>
      </div>
      {judge ? (
        <form className="stack" onSubmit={submit}>
          <label>
            Nombre
            <input
              name="firstName"
              autoComplete="given-name"
              maxLength={100}
              required
            />
          </label>
          <label>
            Apellido
            <input
              name="lastName"
              autoComplete="family-name"
              maxLength={100}
              required
            />
          </label>
          <label>
            Código del evento
            <input
              name="code"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={100}
              required
            />
          </label>
          <button disabled={busy}>
            {busy ? "Ingresando…" : "Ingresar como juez"}
          </button>
          <p role="alert">{error}</p>
        </form>
      ) : (
        <LoginForm returnTo={returnTo} />
      )}
    </>
  );
}
