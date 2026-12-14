"use client";
import {
  useCallback,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { Filters } from "../modules/standings/rules";
import styles from "./standings.module.css";
export function standingsParameters(filters: Filters) {
  return new URLSearchParams(
    Object.entries(filters)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [
        key === "year" ? "seasonYear" : key === "month" ? "jornada" : key,
        String(value),
      ]),
  );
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

export function StandingsFilters({
  filters,
  basePath,
  children,
}: {
  filters: Filters;
  basePath: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const filterId = useId();
  const [pending, startTransition] = useTransition();
  const [selection, setSelection] = useOptimistic(filters);
  const requested = useRef(filters);
  useEffect(() => {
    if (!pending) requested.current = filters;
  }, [filters, pending]);
  const select = useCallback(
    (patch: Partial<Filters>) => {
      const next = { ...requested.current, ...patch };
      requested.current = next;
      const query = standingsParameters(next);
      // Each page has a default division; keep an explicit URL value for General.
      if (!next.division) query.set("division", "all");
      startTransition(() => {
        setSelection(next);
        router.replace(`${basePath}?${query}`, { scroll: false });
      });
    },
    [basePath, router, setSelection, startTransition],
  );
  const division = selection.division ?? "all";
  const divisions = ["Master", "A", "B", "C", "all"] as const;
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
          year={filters.year}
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
        {children}
      </section>
    </>
  );
}
