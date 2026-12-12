"use client";
import {
  useCallback,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import type { Filters } from "../modules/standings/rules";
import type { TableView } from "../modules/standings/service";
import type { previewPosting } from "../modules/standings/posting";
import { EventDialog } from "./event-dialog";
import { post } from "./api";
import styles from "./standings.module.css";
import { ActionIcon } from "./action-icon";

type Summary = Omit<TableView, "photos">;
type Photo = TableView["photos"][number] & { previewUrl: string | null };
type Preview = Awaited<ReturnType<typeof previewPosting>>;
function parameters(view: Pick<Summary, "filters">) {
  return new URLSearchParams(
    Object.entries(view.filters)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [
        key === "year" ? "seasonYear" : key === "month" ? "jornada" : key,
        String(value),
      ]),
  );
}
async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error ?? "No fue posible consultar los puntos.");
  return result;
}
/** The year field stays editable while an earlier navigation completes. */
function SeasonFilter({
  year,
  onSelect,
}: {
  year: number;
  onSelect: (year: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const submitted = useRef(year);
  useEffect(() => {
    const node = input.current;
    if (
      node &&
      ((document.activeElement !== node && timer.current === undefined) ||
        node.value === String(submitted.current))
    )
      node.value = String(year);
    submitted.current = year;
  }, [year]);
  useEffect(() => () => clearTimeout(timer.current), []);
  function apply(value: string) {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (!/^\d{4}$/.test(value)) return;
    const selected = Number(value);
    if (selected < 2000 || selected > 9999 || selected === submitted.current)
      return;
    submitted.current = selected;
    onSelect(selected);
  }
  return (
    <label>
      Temporada
      <input
        ref={input}
        name="seasonYear"
        type="number"
        min={2000}
        max={9999}
        required
        defaultValue={year}
        onChange={(event) => {
          const value = event.currentTarget.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => apply(value), 400);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            apply(event.currentTarget.value);
          }
        }}
      />
    </label>
  );
}

export function StandingsWorkspace({ view }: { view: Summary }) {
  const router = useRouter();
  const filterId = useId();
  const [pending, startTransition] = useTransition();
  const [selection, setSelection] = useOptimistic(view.filters);
  const requested = useRef(view.filters);
  useEffect(() => {
    if (!pending) requested.current = view.filters;
  }, [view.filters, pending]);
  const select = useCallback(
    (patch: Partial<Filters>) => {
      const next = { ...requested.current, ...patch };
      requested.current = next;
      const query = parameters({ filters: next });
      // Absence selects Master in the page, so General must have an explicit URL value.
      if (!next.division) query.set("division", "all");
      startTransition(() => {
        setSelection(next);
        router.replace(`/admin/tablas?${query}`, { scroll: false });
      });
    },
    [router, setSelection, startTransition],
  );
  const division = selection.division ?? "all";
  const divisions = ["Master", "A", "B", "C", "all"] as const;
  const query = parameters(view).toString();
  return (
    <>
      <div
        className={styles.tabs}
        role="tablist"
        aria-label="Divisiones"
        onKeyDown={(event) => {
          const tabs = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              '[role="tab"]',
            ),
          );
          const current = tabs.indexOf(event.target as HTMLButtonElement);
          let next: number;
          if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
          else if (event.key === "ArrowLeft")
            next = (current - 1 + tabs.length) % tabs.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = tabs.length - 1;
          else return;
          event.preventDefault();
          tabs[next].focus();
          tabs[next].click();
        }}
      >
        {divisions.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`${filterId}-${value}`}
            aria-selected={division === value}
            aria-controls={`${filterId}-results`}
            tabIndex={division === value ? 0 : -1}
            onClick={() =>
              select({ division: value === "all" ? undefined : value })
            }
          >
            {value === "all" ? "General" : value}
          </button>
        ))}
      </div>
      <form
        className={styles.tools}
        aria-label="Filtrar clasificación"
        onSubmit={(event) => event.preventDefault()}
      >
        <SeasonFilter
          year={view.filters.year}
          onSelect={(year) => select({ year })}
        />
        <div className={styles.filterField}>
          <label htmlFor={`${filterId}-jornada`}>Jornada</label>
          <select
            id={`${filterId}-jornada`}
            name="jornada"
            value={selection.month ?? ""}
            onChange={(event) =>
              select({
                month: event.target.value
                  ? Number(event.target.value)
                  : undefined,
              })
            }
          >
            <option value="">Todas las jornadas</option>
            {Array.from({ length: 11 }, (_, i) => (
              <option key={i} value={i + 1}>
                Jornada {i + 1}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.filterField}>
          <label htmlFor={`${filterId}-category`}>Categoría</label>
          <select
            id={`${filterId}-category`}
            name="category"
            value={selection.category ?? ""}
            onChange={(event) =>
              select({
                category: (event.target.value ||
                  undefined) as Filters["category"],
              })
            }
          >
            <option value="">Todas</option>
            <option value="bw">Blanco y negro</option>
            <option value="color">Color</option>
          </select>
        </div>
      </form>
      <p role="status" className={styles.filterStatus}>
        {pending ? "Actualizando clasificación…" : ""}
      </p>
      <section
        role="tabpanel"
        id={`${filterId}-results`}
        aria-labelledby={`${filterId}-${division}`}
        aria-busy={pending}
        tabIndex={0}
      >
        <StandingsResults key={query} view={view} query={query} />
      </section>
    </>
  );
}

function StandingsResults({ view, query }: { view: Summary; query: string }) {
  const [page, setPage] = useState(0);
  const [memberId, setMemberId] = useState("");
  const [opener, setOpener] = useState<HTMLButtonElement | null>(null);
  const largestTotal = Math.max(1, ...view.rankings.map((row) => row.total));
  const pageCount = Math.max(1, Math.ceil(view.rankings.length / 25));
  const currentPage = Math.min(page, pageCount - 1);
  return (
    <>
      <header className={styles.heading}>
        <div>
          <p className="eyebrow">
            Liga {view.filters.year} ·{" "}
            {view.filters.month
              ? `Jornada ${view.filters.month}`
              : "Acumulado de temporada"}
          </p>
          <h2>
            {view.filters.division
              ? `División ${view.filters.division}`
              : "Clasificación general"}
          </h2>
        </div>
        <p>
          {view.rankings.length}{" "}
          {view.rankings.length === 1 ? "participante" : "participantes"} ·{" "}
          {view.filters.category === "bw"
            ? "Blanco y negro"
            : view.filters.category === "color"
              ? "Color"
              : "Todas las categorías"}
        </p>
      </header>
      {view.pendingMonthlyEvents > 0 && (
        <p role="status">
          Foto del mes pendiente en {view.pendingMonthlyEvents} evento(s). El
          acumulado todavía no incluye esos bonus.
        </p>
      )}
      {view.history.length > 0 && (
        <p role="status">
          Hay {view.history.length} evento(s) finalizado(s) sin incorporar. Sus
          puntos aún no están en esta tabla.
        </p>
      )}
      <div className={styles.tools}>
        <HistoryReview history={view.history} />
        <EventDialog
          id="exportar-tablas"
          title="Exportar CSV"
          triggerLabel="Exportar"
          triggerIcon={<ActionIcon name="download" />}
        >
          <div className={styles.tools}>
            <a href={`/api/admin/tablas?${query}&export=summary`}>
              <ActionIcon name="download" /> Exportar clasificación CSV
            </a>
            <a href={`/api/admin/tablas?${query}&export=ledger`}>
              <ActionIcon name="download" /> Exportar movimientos CSV
            </a>
          </div>
        </EventDialog>
        <EventDialog
          id="reglas-tablas"
          title="Reglas de puntos"
          triggerLabel="Reglas de puntos"
          triggerIcon={<ActionIcon name="info" />}
        >
          <p>
            Participación: 1 punto por foto. Puestos del primero al quinto: 20,
            15, 10, 5 y 3 puntos. Foto del mes: 5 puntos adicionales.
          </p>
          <p>
            Desempate: victorias de Foto del mes, luego primeros a quintos
            lugares. Si persiste la igualdad, comparten puesto.
          </p>
        </EventDialog>
      </div>
      {memberId && (
        <MemberLedger
          view={view}
          query={query}
          memberId={memberId}
          onMember={setMemberId}
          onClose={() => setMemberId("")}
          opener={opener}
        />
      )}
      {view.rankings.length ? (
        <>
          <div
            className={styles.scroll}
            role="region"
            aria-label="Clasificación completa, desplazamiento horizontal"
            tabIndex={0}
          >
            <table className={styles.table} aria-label="Clasificación de liga">
              <thead>
                <tr>
                  <th scope="col" className={styles.position}>
                    Puesto
                  </th>
                  <th scope="col" className={styles.member}>
                    Socio
                  </th>
                  {!view.filters.division && (
                    <th scope="col" className={styles.division}>
                      División
                    </th>
                  )}
                  <th scope="col">Participación</th>
                  <th scope="col">Premios</th>
                  <th scope="col">Foto del mes</th>
                  <th scope="col">Ajustes</th>
                  <th scope="col" className={styles.total}>
                    Total
                  </th>
                  <th scope="col" className={styles.tiebreak}>
                    Victorias del mes
                  </th>
                  {[1, 2, 3, 4, 5].map((place) => (
                    <th scope="col" key={place} className={styles.place}>
                      {place}.º
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.rankings
                  .slice(currentPage * 25, (currentPage + 1) * 25)
                  .map((row) => (
                    <tr key={row.memberId}>
                      <td className={styles.position}>
                        <span
                          className={styles.rank}
                          data-podium={row.rank <= 3 ? row.rank : undefined}
                        >
                          {row.rank}
                        </span>
                      </td>
                      <th scope="row" className={styles.member}>
                        <button
                          type="button"
                          className={styles.memberButton}
                          aria-haspopup="dialog"
                          onClick={(event) => {
                            setOpener(event.currentTarget);
                            setMemberId(row.memberId);
                          }}
                        >
                          {row.name}
                        </button>
                      </th>
                      {!view.filters.division && (
                        <td className={styles.division}>
                          {row.divisions.join(" · ")}
                        </td>
                      )}
                      <td>{row.participation}</td>
                      <td>{row.placement}</td>
                      <td>{row.monthlyBonus}</td>
                      <td>{row.adjustments}</td>
                      <td
                        className={styles.total}
                        aria-label={`Total: ${row.total} puntos`}
                      >
                        <strong>{row.total}</strong>
                        <span className={styles.totalBar} aria-hidden="true">
                          <span
                            style={{
                              width: `${(row.total / largestTotal) * 100}%`,
                            }}
                          />
                        </span>
                      </td>
                      <td className={styles.tiebreak}>{row.monthlyWins}</td>
                      {row.places.map((count, i) => (
                        <td key={i} className={styles.place}>
                          {count}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <div className={styles.tools}>
              <button
                className="secondary"
                disabled={currentPage === 0}
                onClick={() => {
                  setPage(currentPage - 1);
                }}
              >
                Anterior
              </button>
              <span>
                Página {currentPage + 1} de {pageCount}
              </span>
              <button
                className="secondary"
                disabled={currentPage + 1 >= pageCount}
                onClick={() => {
                  setPage(currentPage + 1);
                }}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="panel">
          No hay participantes con puntos registrados para estos filtros.
        </p>
      )}
    </>
  );
}
function PhotoPreview({ photo }: { photo: Photo }) {
  const [failed, setFailed] = useState(false);
  return photo.previewUrl && !failed ? (
    // Authenticated private preview; never send the original through a public optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={styles.preview}
      src={photo.previewUrl}
      alt={`Miniatura de ${photo.title}`}
      width={56}
      height={56}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <span
      className={styles.previewFallback}
      aria-label={`Miniatura no disponible de ${photo.title}`}
    >
      —
    </span>
  );
}
function PointComposition({
  value,
}: {
  value: Pick<
    Photo,
    "participation" | "placement" | "monthlyBonus" | "adjustments" | "total"
  >;
}) {
  return (
    <div className={styles.composition} aria-label="Composición del total">
      {[
        ["Participación", value.participation],
        ["Premios", value.placement],
        ["Foto del mes", value.monthlyBonus],
        ["Ajustes", value.adjustments],
        ["Total", value.total],
      ].map(([label, points]) => (
        <div key={label}>
          <strong>{points}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
function MemberLedger({
  view,
  query,
  memberId,
  onMember,
  onClose,
  opener,
}: {
  view: Summary;
  query: string;
  memberId: string;
  onMember: (id: string) => void;
  onClose: () => void;
  opener: HTMLButtonElement | null;
}) {
  const memberSelectId = useId();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");
  const [openPhoto, setOpenPhoto] = useState("");
  const [details, setDetails] = useState<{
    key: string;
    photos: Photo[];
    ranking: Summary["rankings"][number] | null;
    error: string;
  } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const key = `${memberId}-${query}-${refresh}`;
  useEffect(() => {
    const node = dialog.current!;
    const previousOverflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    node.querySelector<HTMLButtonElement>("button")?.focus();
    return () => {
      node.close();
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      else
        document
          .querySelector<HTMLElement>(
            '[aria-label="Clasificación completa, desplazamiento horizontal"]',
          )
          ?.focus({ preventScroll: true });
    };
  }, [opener]);
  useEffect(() => {
    const controller = new AbortController();
    void read<{ photos: Photo[]; rankings: Summary["rankings"] }>(
      `/api/admin/tablas?${query}&memberId=${memberId}`,
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted)
          setDetails({
            key,
            photos: result.photos,
            ranking:
              result.rankings.find((row) => row.memberId === memberId) ?? null,
            error: "",
          });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setDetails({
            key,
            photos: [],
            ranking: null,
            error:
              error instanceof Error ? error.message : "No fue posible cargar.",
          });
      });
    return () => controller.abort();
  }, [memberId, query, refresh, key]);
  const current = details?.key === key ? details : null;
  const selected = view.rankings.findIndex((row) => row.memberId === memberId);
  const change = (id: string) => {
    if (!busy) {
      onMember(id);
      setOpenPhoto("");
      setNotice("");
    }
  };
  const groups = new Map<number, Photo[]>();
  for (const photo of current?.photos ?? [])
    groups.set(photo.month, [...(groups.get(photo.month) ?? []), photo]);
  return (
    <dialog
      ref={dialog}
      className={styles.drawer}
      aria-labelledby={titleId}
      aria-busy={busy}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href]",
          ),
        ].filter((node) => node.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1);
        if (!first) {
          event.preventDefault();
          event.currentTarget.focus();
        } else if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === event.currentTarget)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget || busy) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          onClose();
      }}
    >
      <header className={styles.drawerHeader}>
        <h2 id={titleId}>Desglose de puntos</h2>
        <button
          type="button"
          className="secondary"
          aria-label="Cerrar desglose de puntos"
          disabled={busy}
          onClick={onClose}
        >
          Cerrar
        </button>
      </header>
      <div className={styles.drawerBody}>
        <div className={styles.memberNavigation}>
          <button
            type="button"
            className="secondary"
            aria-label="Socio anterior"
            disabled={busy || selected <= 0}
            onClick={() => change(view.rankings[selected - 1].memberId)}
          >
            ←
          </button>
          <label htmlFor={memberSelectId}>
            Socio del desglose
            <select
              id={memberSelectId}
              value={memberId}
              disabled={busy}
              onChange={(event) => change(event.target.value)}
            >
              {view.rankings.map((member) => (
                <option key={member.memberId} value={member.memberId}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="secondary"
            aria-label="Socio siguiente"
            disabled={
              busy || selected < 0 || selected >= view.rankings.length - 1
            }
            onClick={() => change(view.rankings[selected + 1].memberId)}
          >
            →
          </button>
        </div>
        <p role="status">{notice}</p>
        <div className={styles.drawerHeading}>
          <h3>{view.rankings[selected]?.name}</h3>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => setRefresh((value) => value + 1)}
          >
            Actualizar desglose
          </button>
        </div>
        {!current && <p role="status">Cargando movimientos…</p>}
        {current?.error && <p role="alert">{current.error}</p>}
        {current?.ranking && (
          <>
            <p className="muted">
              Liga {view.filters.year} · Puesto {current.ranking.rank}
            </p>
            <PointComposition value={current.ranking} />
          </>
        )}
        {[...groups].map(([jornada, photos]) => (
          <section key={jornada} className={styles.jornada}>
            <header>
              <p className="eyebrow">Jornada {jornada}</p>
              <h3>{photos[0].eventTitle}</h3>
            </header>
            {[...photos]
              .sort(
                (a, b) =>
                  (a.place ?? 6) - (b.place ?? 6) ||
                  a.title.localeCompare(b.title, "es"),
              )
              .map((photo) => (
                <article className={styles.photo} key={photo.id}>
                  <details open={openPhoto === photo.id}>
                    <summary
                      onClick={(event) => {
                        event.preventDefault();
                        if (!busy)
                          setOpenPhoto(openPhoto === photo.id ? "" : photo.id);
                      }}
                    >
                      <PhotoPreview photo={photo} />
                      <span>
                        <span>
                          {photo.title} · {photo.total} puntos
                        </span>
                        <small>
                          División {photo.division} ·{" "}
                          {photo.category === "bw" ? "Blanco y negro" : "Color"}{" "}
                          ·{" "}
                          {photo.place
                            ? `${photo.place}.º puesto`
                            : "Sin premio"}
                        </small>
                      </span>
                    </summary>
                    <PointComposition value={photo} />
                    <details className={styles.movements}>
                      <summary>Registro de movimientos</summary>
                      <p className="muted">
                        Regla {photo.ruleVersion} · Revisión del resultado{" "}
                        {photo.sourceRevision}
                      </p>
                      <ul>
                        {photo.movements.map((movement) => (
                          <li key={movement.id}>
                            <strong>
                              {movement.delta > 0 ? "+" : ""}
                              {movement.delta}
                            </strong>{" "}
                            ·{" "}
                            {
                              {
                                participation: "Participación",
                                placement: "Premio",
                                monthly: "Foto del mes",
                                adjustment: "Ajuste",
                                reversal: "Compensación",
                              }[movement.kind]
                            }{" "}
                            ·{" "}
                            {new Date(movement.createdAt).toLocaleString(
                              "es-GT",
                              { timeZone: "America/Guatemala" },
                            )}
                            {movement.reason && <p>{movement.reason}</p>}
                            <small>Administrador {movement.actorId}</small>
                          </li>
                        ))}
                      </ul>
                    </details>
                    <AdjustmentForm
                      key={photo.revision}
                      photo={photo}
                      busy={busy}
                      onBusy={setBusy}
                      onSaved={() => {
                        setNotice(
                          "Ajuste registrado. La clasificación se actualizó.",
                        );
                        setRefresh((value) => value + 1);
                        router.refresh();
                      }}
                    />
                  </details>
                </article>
              ))}
          </section>
        ))}
      </div>
    </dialog>
  );
}
function AdjustmentForm({
  photo,
  busy,
  onBusy,
  onSaved,
}: {
  photo: Photo;
  busy: boolean;
  onBusy: (value: boolean) => void;
  onSaved: () => void;
}) {
  const operationSelectId = useId();
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [reversesId, setReversesId] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  const operation = useRef<string | null>(null);
  const reversing = photo.movements.find(
    (movement) => movement.id === reversesId,
  );
  const amount = reversing ? -reversing.delta : Number(delta);
  function changed() {
    setReviewed(false);
    operation.current = null;
    setError("");
  }
  const reversible = photo.movements.filter(
    (movement) =>
      movement.kind === "adjustment" &&
      !photo.movements.some((other) => other.reversesId === movement.id),
  );
  return (
    <form
      className="panel stack"
      aria-label={`Ajustar puntos de ${photo.title}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !reviewed) return;
        operation.current ??= crypto.randomUUID();
        onBusy(true);
        setError("");
        try {
          await post("/api/admin/puntos", {
            action: reversesId ? "reverse" : "adjust",
            photoId: photo.id,
            operationId: operation.current,
            revision: photo.revision,
            delta: amount,
            reason,
            reversesId: reversesId || undefined,
          });
          onSaved();
        } catch (error) {
          setError(
            error instanceof Error
              ? error.message
              : "No fue posible registrar el ajuste.",
          );
        } finally {
          onBusy(false);
        }
      }}
    >
      <h3>Ajuste de puntos</h3>
      <div>
        <label htmlFor={operationSelectId}>Operación</label>
        <select
          id={operationSelectId}
          value={reversesId}
          disabled={busy}
          onChange={(e) => {
            changed();
            setReversesId(e.target.value);
          }}
        >
          <option value="">Nuevo ajuste</option>
          {reversible.map((movement) => (
            <option key={movement.id} value={movement.id}>
              Compensar {movement.delta > 0 ? "+" : ""}
              {movement.delta}: {movement.reason}
            </option>
          ))}
        </select>
      </div>
      {!reversesId && (
        <label>
          Puntos a sumar o descontar
          <input
            type="number"
            step={1}
            required
            min={-2147483647}
            max={2147483647}
            disabled={busy}
            value={delta}
            onChange={(e) => {
              changed();
              setDelta(e.target.value);
            }}
          />
        </label>
      )}
      <label>
        Motivo del ajuste
        <input
          required
          maxLength={500}
          value={reason}
          disabled={busy}
          onChange={(e) => {
            changed();
            setReason(e.target.value);
          }}
        />
      </label>
      <p>
        Saldo actual: {photo.total}. Saldo después del ajuste:{" "}
        {Number.isInteger(amount) ? photo.total + amount : "—"}.
      </p>
      <label>
        <input
          type="checkbox"
          checked={reviewed}
          required
          disabled={busy}
          onChange={(e) => setReviewed(e.target.checked)}
        />{" "}
        Revisé el efecto y confirmo este ajuste.
      </label>
      <button
        disabled={
          busy ||
          !reviewed ||
          !Number.isInteger(amount) ||
          amount === 0 ||
          photo.total + amount < 0
        }
      >
        {busy ? "Registrando…" : "Registrar ajuste"}
      </button>
      <p role="alert">{error}</p>
    </form>
  );
}
function HistoryReview({ history }: { history: Summary["history"] }) {
  const eventSelectId = useId();
  const [eventId, setEventId] = useState("");
  const [state, setState] = useState<{
    id: string;
    preview: Preview | null;
    error: string;
  } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  useEffect(() => {
    if (!eventId) return;
    const controller = new AbortController();
    void read<Preview>(
      `/api/admin/puntos?eventId=${eventId}`,
      controller.signal,
    )
      .then((preview) => {
        if (!controller.signal.aborted)
          setState({ id: eventId, preview, error: "" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({
            id: eventId,
            preview: null,
            error:
              error instanceof Error
                ? error.message
                : "No fue posible revisar el historial.",
          });
      });
    return () => controller.abort();
  }, [eventId]);
  const current = state?.id === eventId ? state : null;
  return (
    <EventDialog
      id="incorporar-historial"
      title="Incorporar resultados anteriores"
      triggerLabel={`Incorporar resultados (${history.length})`}
      wide
      busy={busy}
    >
      <p>
        Revisa el evento completo antes de incorporar sus puntos. Esta operación
        no altera sus votos ni resultados.
      </p>
      <div>
        <label htmlFor={eventSelectId}>Evento finalizado</label>
        <select
          id={eventSelectId}
          value={eventId}
          disabled={busy}
          onChange={(e) => {
            setEventId(e.target.value);
            setConfirmed(false);
            setMessage("");
          }}
        >
          <option value="">Selecciona un evento</option>
          {history.map((event) => (
            <option key={event.id} value={event.id}>
              {event.title} · jornada {event.month}
            </option>
          ))}
        </select>
      </div>
      {eventId && !current && <p role="status">Revisando resultados…</p>}
      {current?.error && <p role="alert">{current.error}</p>}
      {current?.preview && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!confirmed || busy || !current.preview) return;
            setBusy(true);
            try {
              await post("/api/admin/puntos", {
                action: "incorporate",
                eventId,
                revision: current.preview.revision,
              });
              setMessage("Resultados incorporados a la tabla.");
              setEventId("");
              router.refresh();
            } catch (error) {
              setState({
                ...current,
                error:
                  error instanceof Error
                    ? error.message
                    : "No fue posible incorporar.",
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>
            {current.preview.participation} puntos por participación +{" "}
            {current.preview.placement} por premios +{" "}
            {current.preview.monthlyBonus} por Foto del mes ={" "}
            {current.preview.participation +
              current.preview.placement +
              current.preview.monthlyBonus}{" "}
            puntos.
          </p>
          <ul>
            {current.preview.photos.map((photo) => (
              <li key={photo.id}>
                {current.preview?.names[photo.memberId]} · {photo.title} ·{" "}
                {photo.division} · {photo.category === "bw" ? "B&N" : "Color"} ·
                participación {photo.participation} + premio {photo.placement}
                {photo.id === current.preview?.monthlyWinnerId
                  ? " + Foto del mes 5"
                  : ""}
              </li>
            ))}
          </ul>
          <label>
            <input
              type="checkbox"
              required
              checked={confirmed}
              disabled={busy}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{" "}
            Revisé los resultados completos y confirmo su incorporación.
          </label>
          <button disabled={busy || !confirmed}>
            {busy ? "Incorporando…" : "Incorporar puntos del evento"}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </EventDialog>
  );
}
