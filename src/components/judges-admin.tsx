"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { EventDialog } from "./event-dialog";
import { judgingRequest } from "./judging-shared";
import styles from "./judging.module.css";
type Judge = { id: string; firstName: string; lastName: string };
function JudgeEditor({ judge }: { judge?: Judge }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      await judgingRequest("/api/admin/jueces", {
        ...Object.fromEntries(new FormData(f)),
        id: judge?.id,
        action: "save",
      });
      setMessage("Juez guardado.");
      f.closest("dialog")?.close();
      if (!judge) f.reset();
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Error al guardar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <EventDialog
      id={`judge-${judge?.id ?? "new"}`}
      title={judge ? "Editar juez" : "Registrar juez"}
      triggerLabel={judge ? "Editar" : "Registrar juez"}
      busy={busy}
    >
      <form className="stack" onSubmit={save}>
        <label>
          Nombre
          <input
            name="firstName"
            defaultValue={judge?.firstName}
            required
            maxLength={100}
          />
        </label>
        <label>
          Apellido
          <input
            name="lastName"
            defaultValue={judge?.lastName}
            required
            maxLength={100}
          />
        </label>
        <button disabled={busy}>{busy ? "Guardando…" : "Guardar juez"}</button>
        <p role="status">{message}</p>
      </form>
    </EventDialog>
  );
}
function DeleteJudge({ judge }: { judge: Judge }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <EventDialog
      id={`delete-${judge.id}`}
      title="Eliminar juez"
      triggerLabel="Eliminar"
      destructive
      busy={busy}
    >
      <p>
        ¿Eliminar a{" "}
        <strong>
          {judge.firstName} {judge.lastName}
        </strong>
        ? Sus participaciones anteriores se conservarán.
      </p>
      <button
        disabled={busy}
        onClick={async (e) => {
          const d = e.currentTarget.closest("dialog");
          setBusy(true);
          try {
            await judgingRequest("/api/admin/jueces", {
              action: "delete",
              id: judge.id,
            });
            d?.close();
            router.refresh();
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "No fue posible eliminar.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        Eliminar juez
      </button>
      <p role="alert">{error}</p>
    </EventDialog>
  );
}
export function JudgesAdmin({ judges }: { judges: Judge[] }) {
  return (
    <section className={styles.shell}>
      <header className={styles.header}>
        <h1>Jueces invitados</h1>
        <JudgeEditor />
      </header>
      <p className="muted">
        Registra a los jueces y asígnalos desde el modo evento.
      </p>
      <ul className={styles.list}>
        {judges.map((j) => (
          <li key={j.id} className={styles.header}>
            <strong>
              {j.firstName} {j.lastName}
            </strong>
            <div className={styles.row}>
              <JudgeEditor judge={j} />
              <DeleteJudge judge={j} />
            </div>
          </li>
        ))}
      </ul>
      {!judges.length && <p>No hay jueces registrados.</p>}
    </section>
  );
}
