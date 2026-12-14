"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { listMembers } from "../modules/membership/service";
import type { ImportRow } from "../modules/membership/roster";
import { EventDialog } from "./event-dialog";
import { InitialsAvatar } from "./initials-avatar";
import { ActionIcon } from "./action-icon";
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
  onBusy,
}: {
  member: Member;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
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
    onBusy(true);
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
      onBusy(false);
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = members.find((member) => member.id === selectedId);
  const [tab, setTab] = useState("Perfil");
  const searchInput = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  function dismissMember() {
    setSelectedId(null);
    setInvitation(null);
    setMessage("");
    requestAnimationFrame(() => {
      (returnFocus.current?.isConnected
        ? returnFocus.current
        : searchInput.current
      )?.focus();
    });
  }
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [csv, setCsv] = useState("");
  const fileRead = useRef(0);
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
    if (result) {
      form.reset();
      form.closest("dialog")?.close();
    }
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
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Padrón</p>
          <h1>Socios del club</h1>
        </div>
        <div className={styles.actions}>
          <EventDialog
            compact
            resetOnClose
            id="register-member"
            title="Registrar socio"
            triggerLabel="Registrar socio"
            triggerClassName={styles.primary}
            triggerIcon={<ActionIcon name="plus" />}
            busy={busy}
            onDismiss={() => setMessage("")}
          >
            {() => (
              <section className="stack">
                <form className="stack" onSubmit={create}>
                  <label>
                    Nombre del socio
                    <input name="name" required maxLength={120} />
                  </label>
                  <p className="muted">
                    Los socios nuevos ingresan a la división C.
                  </p>
                  <button disabled={busy}>Registrar socio</button>
                </form>
                <p role="status">{message}</p>
              </section>
            )}
          </EventDialog>
          <EventDialog
            compact
            triggerIcon={<ActionIcon name="upload" />}
            id="import-members"
            title="Importar CSV"
            triggerLabel="Importar CSV"
            triggerClassName={styles.outline}
            busy={busy}
            onDismiss={() => {
              fileRead.current++;
              setCsv("");
              setPreview(null);
              setMessage("");
            }}
          >
            {() => (
              <section className="stack">
                <p>
                  Exporta una copia aprobada a CSV UTF-8 con las columnas{" "}
                  <code>nombre,division</code>. Divisiones: Master, A, B, C. No
                  se combinan nombres duplicados.
                </p>
                <label>
                  Archivo CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    disabled={busy}
                    onChange={async (event) => {
                      const readId = ++fileRead.current;
                      setPreview(null);
                      setCsv("");
                      setMessage("");
                      const file = event.target.files?.[0];
                      if (!file) return;
                      if (file.size > 48_000) {
                        setMessage("El CSV supera el límite de 48 KB.");
                        setCsv("");
                        return;
                      }
                      try {
                        const value = await file.text();
                        if (readId === fileRead.current) setCsv(value);
                      } catch {
                        if (readId === fileRead.current)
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
                <p role="status">{message}</p>
              </section>
            )}
          </EventDialog>
        </div>
      </header>
      <section className={styles.card} id="padron">
        <h2>Socios ({members.length})</h2>
        <label className={styles.search}>
          <span className={styles.searchLabel}>Buscar socio</span>
          <ActionIcon name="inspect" />
          <input
            ref={searchInput}
            type="search"
            placeholder="Buscar nombre o usuario"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className={styles.filters}>
          {(
            [
              [
                "Filtrar por división",
                division,
                setDivision,
                [
                  ["", "Todas"],
                  ["Master", "Master"],
                  ["A", "A"],
                  ["B", "B"],
                  ["C", "C"],
                ],
              ],
              [
                "Estado de membresía",
                status,
                setStatus,
                [
                  ["", "Todas"],
                  ["active", "Activa"],
                  ["inactive", "Inactiva"],
                ],
              ],
              [
                "Estado de cuenta",
                activation,
                setActivation,
                [
                  ["", "Todas"],
                  ["activated", "Activada"],
                  ["pending", "Sin activar"],
                ],
              ],
            ] as const
          ).map(([label, value, update, options]) => (
            <div
              role="group"
              aria-label={label}
              key={label}
              className={styles.chips}
            >
              <span>
                {label === "Filtrar por división"
                  ? "División"
                  : label === "Estado de membresía"
                    ? "Membresía"
                    : "Cuenta"}
              </span>
              {options.map(([key, text]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={value === key}
                  onClick={() => update(key)}
                >
                  {text}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="toolbar">
          <p aria-live="polite">
            {filtered.length} de {members.length} socios
          </p>
        </div>
        {!filtered.length && members.length > 0 && (
          <p>No hay socios que coincidan con los filtros.</p>
        )}
        <div className={styles.members}>
          {filtered.map((member) => (
            <button
              key={member.id}
              type="button"
              className={styles.member}
              data-testid="member-row"
              aria-haspopup="dialog"
              onClick={(event) => {
                returnFocus.current = event.currentTarget;
                setMessage("");
                setInvitation(null);
                setTab("Perfil");
                setSelectedId(member.id);
              }}
            >
              <InitialsAvatar name={member.name} division={member.division} />
              <span className={styles.identity}>
                <strong>{member.name}</strong>
                {member.username && <small>@{member.username}</small>}
              </span>
              <span className={styles.badges}>
                <span>División {member.division}</span>
                <span data-active={member.active}>
                  {member.active ? "Activa" : "Inactiva"}
                </span>
                <span>
                  {member.activated ? "Cuenta activada" : "Sin activar"}
                </span>
              </span>
              <ActionIcon name="next" />
            </button>
          ))}
        </div>
        {!members.length && (
          <p>
            No hay socios registrados. Agrega uno o importa el padrón aprobado.
          </p>
        )}
      </section>
      {selected && (
        <EventDialog
          key={selected.id}
          compact
          id="member-detail"
          title={selected.name}
          triggerLabel="Ficha del socio"
          hideTrigger
          open
          busy={busy}
          onDismiss={dismissMember}
        >
          <div className={styles.detailHeading}>
            <InitialsAvatar name={selected.name} division={selected.division} />
            <div>
              <strong>{selected.name}</strong>
              {selected.username && <p>@{selected.username}</p>}
              <p>
                División {selected.division} ·{" "}
                {selected.active ? "Activa" : "Inactiva"} ·{" "}
                {selected.activated ? "Cuenta activada" : "Sin activar"}
              </p>
            </div>
          </div>
          <div
            role="tablist"
            aria-label="Ficha del socio"
            className={styles.tabs}
          >
            {["Perfil", "División", "Acceso"].map((name, index, tabs) => (
              <button
                key={name}
                id={`member-tab-${index}`}
                role="tab"
                type="button"
                aria-selected={tab === name}
                aria-controls={`member-panel-${index}`}
                tabIndex={tab === name ? 0 : -1}
                disabled={busy}
                onClick={() => setTab(name)}
                onKeyDown={(event) => {
                  const offset =
                    event.key === "ArrowRight"
                      ? 1
                      : event.key === "ArrowLeft"
                        ? -1
                        : 0;
                  if (!offset && event.key !== "Home" && event.key !== "End")
                    return;
                  event.preventDefault();
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? 2
                        : (index + offset + tabs.length) % tabs.length;
                  setTab(tabs[next]);
                  document.getElementById(`member-tab-${next}`)?.focus();
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id="member-panel-0"
            aria-labelledby="member-tab-0"
            hidden={tab !== "Perfil"}
          >
            <form
              className="stack"
              onSubmit={async (event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                await run(
                  {
                    action: "update",
                    id: selected.id,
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
                  disabled={busy}
                  name="name"
                  defaultValue={selected.name}
                  required
                  maxLength={120}
                />
              </label>
              <label className="checkbox">
                <input
                  disabled={busy}
                  type="checkbox"
                  name="active"
                  defaultChecked={selected.active}
                />
                Membresía activa
              </label>
              <button disabled={busy}>Guardar socio</button>
            </form>

            <p className="muted">
              Desactivar la membresía conserva su cuenta, fotografías e
              historial.
            </p>
          </div>
          <div
            role="tabpanel"
            id="member-panel-1"
            aria-labelledby="member-tab-1"
            hidden={tab !== "División"}
          >
            <div
              className={styles.capacity}
              aria-label="Ocupación de divisiones"
            >
              {(["Master", "A", "B", "C"] as const).map((division) => (
                <span key={division}>
                  División {division}
                  <strong>
                    {
                      members.filter(
                        (member) =>
                          member.active && member.division === division,
                      ).length
                    }{" "}
                    /{" "}
                    {division === "Master"
                      ? 3
                      : division === "A"
                        ? 8
                        : division === "B"
                          ? 10
                          : "Sin límite"}
                  </strong>
                </span>
              ))}
            </div>
            <DivisionChange
              key={`${selected.id}-${selected.division}`}
              member={selected}
              disabled={busy}
              onBusy={setBusy}
            />
          </div>
          <div
            role="tabpanel"
            id="member-panel-2"
            aria-labelledby="member-tab-2"
            hidden={tab !== "Acceso"}
          >
            <p>
              {selected.activated
                ? "Genera un enlace de recuperación después de confirmar su identidad."
                : "Comparte una invitación privada para que el socio elija su usuario y contraseña."}
            </p>
            {!selected.active && (
              <p>Activa la membresía para generar un enlace de acceso.</p>
            )}
            {selected.active && (
              <form
                className="stack"
                onSubmit={(event) => void generate(event, selected)}
              >
                {selected.activated && (
                  <label>
                    Identidad confirmada
                    <select
                      name="verification"
                      required
                      defaultValue=""
                      disabled={busy}
                    >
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
                  {selected.activated
                    ? "Crear enlace de recuperación"
                    : "Crear invitación de activación"}
                </button>
              </form>
            )}

            {selected.active && invitation && (
              <section
                className={styles.invitation}
                aria-label="Invitación creada"
              >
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
          </div>
          <p role="status" aria-live="polite">
            {message}
          </p>
        </EventDialog>
      )}
    </>
  );
}
