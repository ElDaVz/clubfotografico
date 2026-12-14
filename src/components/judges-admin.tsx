"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { EventDialog } from "./event-dialog";
import { judgingRequest } from "./judging-shared";
import { ActionIcon } from "./action-icon";
import { InitialsAvatar } from "./initials-avatar";
import styles from "./judges-admin.module.css";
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
      resetOnClose
      busy={busy}
      compact
      onDismiss={() => setMessage("")}
      triggerIcon={<ActionIcon name={judge ? "edit" : "plus"} />}
      triggerClassName={judge ? styles.outline : styles.primary}
    >
      {() => (
        <form className="stack" onSubmit={save}>
          <label>
            Nombre
            <input
              disabled={busy}
              name="firstName"
              defaultValue={judge?.firstName}
              required
              maxLength={100}
            />
          </label>
          <label>
            Apellido
            <input
              disabled={busy}
              name="lastName"
              defaultValue={judge?.lastName}
              required
              maxLength={100}
            />
          </label>
          <button disabled={busy}>
            {busy ? "Guardando…" : "Guardar juez"}
          </button>
          <p role="status">{message}</p>
        </form>
      )}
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
      triggerLabel={`Eliminar juez ${judge.firstName} ${judge.lastName}`}
      triggerIcon={<ActionIcon name="trash" />}
      triggerClassName={styles.remove}
      iconOnly
      compact
      onDismiss={() => setError("")}
      destructive
      resetOnClose
      busy={busy}
    >
      <p>
        ¿Eliminar a{" "}
        <strong>
          {judge.firstName} {judge.lastName}
        </strong>
        ? No estará disponible para nuevas asignaciones. Sus asignaciones y
        participaciones anteriores se conservarán.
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
              e instanceof Error
                ? e.message
                : "No fue posible eliminar al juez.",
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
        <div>
          <p className={styles.eyebrow}>Panel de juzgamiento</p>
          <h1>Jueces invitados</h1>
        </div>
        <JudgeEditor />
      </header>
      <p className="muted">
        Regístralos aquí y asígnalos desde el modo evento.
      </p>
      <ul className={styles.list}>
        {judges.map((j) => (
          <li key={j.id} className={styles.card}>
            <InitialsAvatar name={`${j.firstName} ${j.lastName}`} />
            <strong>
              {j.firstName} {j.lastName}
            </strong>
            <span className={styles.badge}>
              <ActionIcon name="scales" />
              Disponible
            </span>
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
