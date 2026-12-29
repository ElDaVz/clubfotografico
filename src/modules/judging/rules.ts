import { AppError } from "../../shared/errors";

export const RULE_VERSION = "median-placements-immutable-v1";
export function podiumLimit(division: string): 1 | 3 | 5 {
  if (
    division === "master_shot" ||
    division === "annual_color" ||
    division === "annual_bw"
  )
    return 1;
  return division === "Master" ? 3 : 5;
}
export type AdvanceMode = "median" | "top-one" | "top-three" | "top-five";
export type Scored = { id: string; total: number };
export type Plan = {
  kind: "elimination" | "placement" | "tie";
  entries: string[];
  tie?: {
    purpose: "select" | "last";
    slots: number;
    retained: string[];
    base: Scored[];
  };
};
export type Decision = {
  next: Plan | null;
  placed: { id: string; place: number }[];
};
export function score(value: unknown) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 5
  )
    throw new AppError("Selecciona un punteo entero de 1 a 5.");
  return value;
}
export function median(values: number[]) {
  if (!values.length) throw new AppError("No hay fotografías.");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
function placeLast(base: Scored[]): Decision {
  if (base.length === 1)
    return { next: null, placed: [{ id: base[0].id, place: 1 }] };
  const low = Math.min(...base.map((p) => p.total));
  const tied = base.filter((p) => p.total === low).map((p) => p.id);
  if (tied.length > 1)
    return {
      next: {
        kind: "tie",
        entries: tied,
        tie: { purpose: "last", slots: 1, retained: [], base },
      },
      placed: [],
    };
  return awardLast(base, tied[0]);
}
function awardLast(base: Scored[], id: string): Decision {
  const rest = base.filter((p) => p.id !== id).map((p) => p.id);
  return base.length === 2
    ? {
        next: null,
        placed: [
          { id, place: 2 },
          { id: rest[0], place: 1 },
        ],
      }
    : {
        next: { kind: "placement", entries: rest },
        placed: [{ id, place: base.length }],
      };
}
function selectTop(base: Scored[], limit: number): Decision {
  if (base.length === 1)
    return { next: null, placed: [{ id: base[0].id, place: 1 }] };
  if (base.length <= limit) return placeLast(base);
  const sorted = [...base].sort((a, b) => b.total - a.total);
  const cutoff = sorted[limit - 1].total;
  const retained = base.filter((p) => p.total > cutoff).map((p) => p.id);
  const tied = base.filter((p) => p.total === cutoff).map((p) => p.id);
  const slots = limit - retained.length;
  if (tied.length === slots) {
    const winners = base.filter(
      (p) => retained.includes(p.id) || tied.includes(p.id),
    );
    if (limit === 1)
      return { next: null, placed: [{ id: winners[0].id, place: 1 }] };
    return placeLast(winners);
  }
  return {
    next: {
      kind: "tie",
      entries: tied,
      tie: { purpose: "select", slots, retained, base },
    },
    placed: [],
  };
}
export function decide(
  plan: Plan,
  totals: Scored[],
  mode: AdvanceMode = "median",
  limit = 5,
): Decision {
  if (
    totals.length !== plan.entries.length ||
    new Set(totals.map((p) => p.id)).size !== totals.length ||
    totals.some(
      (p) => !plan.entries.includes(p.id) || !Number.isFinite(p.total),
    )
  )
    throw new AppError("La ronda no tiene resultados completos.", 409);
  if (plan.kind === "placement") return placeLast(totals);
  if (plan.kind === "elimination") {
    if (mode === "top-one" || mode === "top-three" || mode === "top-five")
      return selectTop(totals, limit);
    const cutoff = median(totals.map((p) => p.total));
    const entries = totals.filter((p) => p.total >= cutoff).map((p) => p.id);
    // Do not discard placements when median would leave fewer finalists than the podium.
    if (entries.length < limit && entries.length !== totals.length)
      throw new AppError(
        limit === 1
          ? "Selecciona la ganadora para conservar el primer lugar."
          : limit === 3
            ? "Selecciona los tres finalistas para conservar los puestos disponibles."
            : "Selecciona los cinco finalistas para conservar los puestos disponibles.",
        409,
      );
    // Winner-only competitions end once a single photo survives the median.
    if (limit === 1 && entries.length === 1)
      return { next: null, placed: [{ id: entries[0], place: 1 }] };
    return { next: { kind: "elimination", entries }, placed: [] };
  }
  const tie = plan.tie;
  if (!tie) throw new AppError("Desempate sin contexto.", 409);
  const sorted = [...totals].sort((a, b) =>
    tie.purpose === "select" ? b.total - a.total : a.total - b.total,
  );
  const cutoff = sorted[tie.slots - 1].total;
  const better = totals
    .filter((p) =>
      tie.purpose === "select" ? p.total > cutoff : p.total < cutoff,
    )
    .map((p) => p.id);
  const boundary = totals.filter((p) => p.total === cutoff).map((p) => p.id);
  const slots = tie.slots - better.length;
  if (boundary.length > slots)
    return {
      next: {
        kind: "tie",
        entries: boundary,
        tie: { ...tie, slots, retained: [...tie.retained, ...better] },
      },
      placed: [],
    };
  const selected = [...tie.retained, ...better, ...boundary];
  if (tie.purpose === "last") return awardLast(tie.base, selected[0]);
  if (selected.length === 1)
    return { next: null, placed: [{ id: selected[0], place: 1 }] };
  return placeLast(tie.base.filter((p) => selected.includes(p.id)));
}
