"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { listMembers } from "../modules/membership/service";
import type { ImportRow } from "../modules/membership/roster";
import { post } from "./api";
import styles from "./roster.module.css";
import {
  filterMembers,
  type MemberFilters,
} from "../modules/membership/presentation";

type Member = Awaited<ReturnType<typeof listMembers>>[number];
type Invitation = { link: string; expiresAt: string };

function DivisionChange({
  member,
  disabled,
}: {
  member: Member;
  disabled: boolean;
}) {
  const router = useRouter();
  const [division, setDivision] = useState(member.division);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      await post("/api/admin/miembros", {
        action: "change-division",
        id: member.id,
        previousDivision: member.division,
        division,
        reason: new FormData(form).get("reason"),
      });
      setMessage(`División actualizada a ${division}.`);
      form.reset();
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No fue posible cambiar la división.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="stack"
      aria-label={`Cambiar división de ${member.name}`}
      onSubmit={submit}
    >
      <h3>Cambiar división</h3>
      <p className="muted">
        División actual: {member.division}. El cambio se aplica a nuevas
        inscripciones. Los eventos donde ya tiene espacios registrados conservan
        su división; los puntos no se recalculan.
      </p>
      <label htmlFor={`division-${member.id}`}>Nueva división</label>
      <select
        id={`division-${member.id}`}
        value={division}
        onChange={(event) =>
          setDivision(event.target.value as Member["division"])
        }
        disabled={busy || disabled}
      >
        {["Master", "A", "B", "C"].map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
      <label htmlFor={`division-reason-${member.id}`}>
        Motivo del cambio de división
      </label>
      <textarea
        id={`division-reason-${member.id}`}
        name="reason"
        required
        maxLength={500}
        rows={2}
        disabled={busy || disabled}
      />
      <p className="muted">
        Cupos activos: Master 3, A 8 y B 10. La división C no tiene límite.
      </p>
      <button
        className="secondary"
        disabled={busy || disabled || division === member.division}
      >
        {busy ? "Cambiando división…" : "Guardar división"}
      </button>
      <p role="status" aria-live="polite">
        {message}
      </p>
    </form>
  );
}

export function Roster({
  members,
  initialFilters,
}: {
  members: Member[];
  initialFilters?: Partial<MemberFilters>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<ImportRow[] | null>(null);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [search, setSearch] = useState(initialFilters?.search ?? "");
  const [division, setDivision] = useState(initialFilters?.division ?? "");
  const [status, setStatus] = useState(initialFilters?.status ?? "");
  const [activation, setActivation] = useState(
    initialFilters?.activation ?? "",
  );
  const filtered = filterMembers(members, {
    search,
    division,
    status,
    activation,
  });

  async function run<T>(
    body: Record<string, unknown>,
    success: string,
  ): Promise<T | undefined> {
    setBusy(true);
    setMessage("");
    setInvitation(null);
    try {
      const response = await post<{ result: T }>("/api/admin/miembros", body);
      setMessage(success);
      router.refresh();
      return response.result;
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "No fue posible guardar.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await run(
      { action: "create", name: new FormData(form).get("name") },
      "Socio registrado en división C.",
    );
    if (result) form.reset();
  }

  async function generate(event: FormEvent<HTMLFormElement>, member: Member) {
    event.preventDefault();
    const verification = new FormData(event.currentTarget).get("verification");
    const result = await run<Invitation>(
      {
        action: "invite",
        id: member.id,
        purpose: member.activated ? "recovery" : "activation",
        verification,
      },
      "Invitación creada. Compártela de forma privada por WhatsApp.",
    );
    if (result) setInvitation(result);
  }

  return (
    <>
      <p role="status" aria-live="polite">
        {message}
      </p>
      {invitation && (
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
          <p>
            Vence:{" "}
            {new Intl.DateTimeFormat("es-GT", {
              timeZone: "America/Guatemala",
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(invitation.expiresAt))}{" "}
            (Guatemala).
          </p>
          <p>
            Se muestra únicamente ahora. Crear otra invitación invalida la
            anterior.
          </p>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(invitation.link);
                setMessage("Enlace copiado.");
              } catch {
                setMessage("Selecciona y copia el enlace manualmente.");
              }
            }}
          >
            Copiar enlace
          </button>
        </section>
      )}
      <div className={styles.tools}>
        <section className="panel">
          <h2>Registrar socio</h2>
          <form className="stack" onSubmit={create}>
            <label>
              Nombre del socio
              <input name="name" required maxLength={120} />
            </label>
            <p className="muted">Los socios nuevos ingresan a la división C.</p>
            <button disabled={busy}>Registrar socio</button>
          </form>
        </section>
        <section className="panel">
          <h2>Importar padrón inicial</h2>
          <p>
            Exporta una copia aprobada a CSV UTF-8 con las columnas{" "}
            <code>nombre,division</code>. Divisiones: Master, A, B, C. No se
            combinan nombres duplicados.
          </p>
          <label>
            Archivo CSV
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={async (event) => {
                setPreview(null);
                const file = event.target.files?.[0];
                if (!file) return;
                if (file.size > 48_000) {
                  setMessage("El CSV supera el límite de 48 KB.");
                  setCsv("");
                  return;
                }
                try {
                  setCsv(await file.text());
                } catch {
                  setMessage("No fue posible leer el archivo.");
                }
              }}
            />
          </label>
          <button
            disabled={busy || !csv}
            type="button"
            onClick={async () => {
              setPreview(null);
              const result = await run<ImportRow[]>(
                { action: "preview", csv },
                "Vista previa validada. Confirma para importar.",
              );
              if (result) setPreview(result);
            }}
          >
            Validar y previsualizar
          </button>
          {preview && (
            <>
              <div className={styles.preview}>
                <table>
                  <caption>Vista previa del padrón</caption>
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>División</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((row, index) => (
                      <tr key={index}>
                        <td>{row.name}</td>
                        <td>{row.division}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                disabled={busy}
                type="button"
                onClick={async () => {
                  const result = await run<{ count: number }>(
                    { action: "import", csv, confirmed: true },
                    "Padrón importado.",
                  );
                  if (result) {
                    setPreview(null);
                    setCsv("");
                  }
                }}
              >
                Confirmar importación de {preview.length} socios
              </button>
            </>
          )}
        </section>
      </div>
      <section className="panel" id="padron">
        <h2>Socios ({members.length})</h2>
        <label>
          Buscar socio
          <input
            type="search"
            placeholder="Nombre o usuario"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="filter-grid">
          <div>
            <label htmlFor="member-division">Filtrar por división</label>
            <select
              id="member-division"
              value={division}
              onChange={(event) => setDivision(event.target.value)}
            >
              <option value="">Todas las divisiones</option>
              {["Master", "A", "B", "C"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="member-status">Estado de membresía</label>
            <select
              id="member-status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">Todos los estados</option>
              <option value="active">Activa</option>
              <option value="inactive">Inactiva</option>
            </select>
          </div>
          <div>
            <label htmlFor="member-activation">Estado de cuenta</label>
            <select
              id="member-activation"
              value={activation}
              onChange={(event) => setActivation(event.target.value)}
            >
              <option value="">Todas las cuentas</option>
              <option value="activated">Activada</option>
              <option value="pending">Sin activar</option>
            </select>
          </div>
        </div>
        <div className="toolbar">
          <p aria-live="polite">
            {filtered.length} de {members.length} socios
          </p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setSearch("");
              setDivision("");
              setStatus("");
              setActivation("");
            }}
          >
            Limpiar filtros
          </button>
        </div>
        {!filtered.length && members.length > 0 && (
          <p>No hay socios que coincidan con los filtros.</p>
        )}
        {filtered.map((member) => (
          <details
            key={member.id}
            className={styles.member}
            data-testid="member-row"
          >
            <summary>
              {member.name} · {member.division} ·{" "}
              {member.active ? "Activo" : "Inactivo"} ·{" "}
              {member.activated ? "Cuenta activada" : "Sin activar"}
            </summary>
            {member.username && <p>Usuario: {member.username}</p>}
            <form
              className="stack"
              onSubmit={async (event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                await run(
                  {
                    action: "update",
                    id: member.id,
                    name: form.get("name"),
                    active: form.get("active") === "on",
                  },
                  "Socio actualizado.",
                );
              }}
            >
              <label>
                Nombre
                <input
                  name="name"
                  defaultValue={member.name}
                  required
                  maxLength={120}
                />
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={member.active}
                />
                Membresía activa
              </label>
              <button disabled={busy}>Guardar socio</button>
            </form>
            <DivisionChange
              key={`${member.id}-${member.division}`}
              member={member}
              disabled={busy}
            />
            {member.active && (
              <form
                className="stack"
                onSubmit={(event) => void generate(event, member)}
              >
                {member.activated && (
                  <label>
                    Identidad confirmada
                    <select name="verification" required defaultValue="">
                      <option value="" disabled>
                        Selecciona cómo verificaste su identidad
                      </option>
                      <option value="whatsapp">
                        Conversación habitual de WhatsApp
                      </option>
                      <option value="in_person">En persona</option>
                    </select>
                  </label>
                )}
                <button className="secondary" disabled={busy}>
                  {member.activated
                    ? "Crear enlace de recuperación"
                    : "Crear invitación de activación"}
                </button>
              </form>
            )}
          </details>
        ))}
        {!members.length && (
          <p>
            No hay socios registrados. Agrega uno o importa el padrón aprobado.
          </p>
        )}
      </section>
    </>
  );
}
