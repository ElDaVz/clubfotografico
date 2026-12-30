"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { listAdministrators } from "../modules/authentication/administrators";
import { ActionIcon } from "./action-icon";
import { post } from "./api";
import { EventDialog } from "./event-dialog";
import { InitialsAvatar } from "./initials-avatar";
import {
  formatExpiry,
  IdentityVerification,
  InvitationLink,
  type Invitation,
} from "./invitation-link";
import dialogStyles from "./events.module.css";
import styles from "./roster.module.css";

type Listing = Awaited<ReturnType<typeof listAdministrators>>;

export function Administrators({
  administrators,
  pending,
  currentId,
}: Listing & { currentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const account = administrators.find((row) => row.id === selectedId);
  const invited = pending.find((row) => row.id === selectedId);
  const selected = account ?? invited;

  function reset() {
    setMessage("");
    setInvitation(null);
    setConfirming(false);
  }
  function dismiss() {
    setSelectedId(null);
    reset();
    requestAnimationFrame(() => {
      (returnFocus.current?.isConnected
        ? returnFocus.current
        : heading.current
      )?.focus();
    });
  }
  function select(id: string, trigger: HTMLButtonElement) {
    returnFocus.current = trigger;
    reset();
    setSelectedId(id);
  }

  async function run<T>(body: Record<string, unknown>, success: string) {
    setBusy(true);
    reset();
    try {
      const { result } = await post<{ result: T }>(
        "/api/admin/administradores",
        body,
      );
      setMessage(success);
      router.refresh();
      return { result };
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "No fue posible guardar.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function createLink(body: Record<string, unknown>) {
    const response = await run<Invitation>(
      body,
      "Enlace creado. Compártelo de forma privada por WhatsApp.",
    );
    if (response) setInvitation(response.result);
  }

  return (
    <>
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Acceso</p>
          <h1 ref={heading} tabIndex={-1}>
            Administradores
          </h1>
        </div>
        <div className={styles.actions}>
          <EventDialog
            compact
            resetOnClose
            id="invite-administrator"
            title="Invitar administrador"
            triggerLabel="Invitar administrador"
            triggerClassName={styles.primary}
            triggerIcon={<ActionIcon name="plus" />}
            busy={busy}
            onDismiss={reset}
          >
            {() => (
              <section className="stack">
                {invitation ? (
                  <InvitationLink
                    invitation={invitation}
                    onMessage={setMessage}
                  />
                ) : (
                  <form
                    className="stack"
                    onSubmit={(event: FormEvent<HTMLFormElement>) => {
                      event.preventDefault();
                      void createLink({
                        action: "invite",
                        name: new FormData(event.currentTarget).get("name"),
                      });
                    }}
                  >
                    <label>
                      Nombre completo
                      <input
                        name="name"
                        required
                        maxLength={120}
                        disabled={busy}
                      />
                    </label>
                    <p className="muted">
                      Tendrá acceso a toda la administración. Esta cuenta no
                      participa en competencias; para competir usará su cuenta
                      de socio.
                    </p>
                    <button disabled={busy}>Crear invitación</button>
                  </form>
                )}
                <p role="status">{message}</p>
              </section>
            )}
          </EventDialog>
        </div>
      </header>

      <section className={styles.card} aria-labelledby="administrators-title">
        <h2 id="administrators-title">Cuentas ({administrators.length})</h2>
        <div className={styles.members}>
          {administrators.map((row) => (
            <button
              key={row.id}
              type="button"
              className={styles.member}
              data-testid="administrator-row"
              aria-haspopup="dialog"
              onClick={(event) => select(row.id, event.currentTarget)}
            >
              <InitialsAvatar name={row.name} />
              <span className={styles.identity}>
                <strong>{row.name}</strong>
                <small>@{row.username}</small>
              </span>
              <span className={styles.badges}>
                {row.id === currentId && <span>Tu cuenta</span>}
                <span data-active={row.enabled}>
                  {row.enabled ? "Activa" : "Desactivada"}
                </span>
              </span>
              <ActionIcon name="next" />
            </button>
          ))}
        </div>
      </section>

      {pending.length > 0 && (
        <section
          className={`${styles.card} ${styles.nextCard}`}
          aria-labelledby="pending-title"
        >
          <h2 id="pending-title">Invitaciones pendientes ({pending.length})</h2>
          <div className={styles.members}>
            {pending.map((row) => (
              <button
                key={row.id}
                type="button"
                className={styles.member}
                data-testid="administrator-invitation"
                aria-haspopup="dialog"
                onClick={(event) => select(row.id, event.currentTarget)}
              >
                <InitialsAvatar name={row.name} />
                <span className={styles.identity}>
                  <strong>{row.name}</strong>
                  <small>
                    {row.expired ? "Venció" : "Vence"}:{" "}
                    {formatExpiry(row.expiresAt)}
                  </small>
                </span>
                <span className={styles.badges}>
                  <span>{row.expired ? "Vencida" : "Pendiente"}</span>
                </span>
                <ActionIcon name="next" />
              </button>
            ))}
          </div>
        </section>
      )}

      {selected && (
        <EventDialog
          key={selected.id}
          compact
          id="administrator-detail"
          title={selected.name}
          triggerLabel="Ficha del administrador"
          hideTrigger
          open
          busy={busy}
          onDismiss={dismiss}
        >
          <div className="stack">
            <div className={styles.detailHeading}>
              <InitialsAvatar name={selected.name} />
              <div>
                <strong>{selected.name}</strong>
                <p>
                  {account
                    ? `@${account.username} · ${account.enabled ? "Activa" : "Desactivada"}`
                    : invited?.expired
                      ? "Invitación vencida"
                      : "Invitación pendiente"}
                </p>
              </div>
            </div>

            {account && !confirming && (
              <form
                key={`${account.name}-${account.username}`}
                className="stack"
                aria-label="Datos del administrador"
                onSubmit={(event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void run(
                    {
                      action: "update",
                      id: account.id,
                      name: form.get("name"),
                      username: form.get("username"),
                    },
                    "Datos actualizados.",
                  );
                }}
              >
                <label>
                  Nombre completo
                  <input
                    name="name"
                    defaultValue={account.name}
                    required
                    maxLength={120}
                    disabled={busy}
                  />
                </label>
                <label>
                  Usuario
                  <input
                    name="username"
                    defaultValue={account.username}
                    required
                    minLength={3}
                    maxLength={32}
                    pattern="[A-Za-z0-9_.\-]+"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={busy}
                  />
                </label>
                <button disabled={busy}>Guardar datos</button>
              </form>
            )}

            {account?.id === currentId && (
              <p className="muted">
                Otro administrador puede ayudarte a cambiar tu contraseña o
                desactivar esta cuenta.
              </p>
            )}

            {account && account.id !== currentId && account.enabled && (
              <>
                {!confirming && (
                  <form
                    className="stack"
                    onSubmit={(event: FormEvent<HTMLFormElement>) => {
                      event.preventDefault();
                      void createLink({
                        action: "recover",
                        id: account.id,
                        verification: new FormData(event.currentTarget).get(
                          "verification",
                        ),
                      });
                    }}
                  >
                    <IdentityVerification disabled={busy} />
                    <button className="secondary" disabled={busy}>
                      Crear enlace de recuperación
                    </button>
                  </form>
                )}
                {confirming ? (
                  <section
                    className="stack"
                    aria-label="Confirmar desactivación"
                  >
                    <p>
                      {account.name} perderá el acceso de inmediato y se
                      cancelarán las invitaciones de administrador que creó. El
                      historial de sus acciones se conserva.
                    </p>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={dialogStyles.danger}
                        disabled={busy}
                        onClick={() =>
                          void run(
                            {
                              action: "set-enabled",
                              id: account.id,
                              enabled: false,
                            },
                            "Acceso desactivado.",
                          )
                        }
                      >
                        Confirmar desactivación
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => setConfirming(false)}
                      >
                        Conservar acceso
                      </button>
                    </div>
                  </section>
                ) : (
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      reset();
                      setConfirming(true);
                    }}
                  >
                    <ActionIcon name="userMinus" /> Desactivar acceso
                  </button>
                )}
              </>
            )}

            {account && account.id !== currentId && !account.enabled && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(
                    { action: "set-enabled", id: account.id, enabled: true },
                    "Acceso reactivado.",
                  )
                }
              >
                <ActionIcon name="userCheck" /> Reactivar acceso
              </button>
            )}

            {invited && (
              <div className={styles.actions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void createLink({ action: "renew", id: invited.id })
                  }
                >
                  Crear enlace nuevo
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={async () => {
                    const response = await run(
                      { action: "cancel", id: invited.id },
                      "",
                    );
                    if (response) dismiss();
                  }}
                >
                  Cancelar invitación
                </button>
              </div>
            )}

            {invitation && (
              <InvitationLink invitation={invitation} onMessage={setMessage} />
            )}
            <p role="status" aria-live="polite">
              {message}
            </p>
          </div>
        </EventDialog>
      )}
    </>
  );
}
