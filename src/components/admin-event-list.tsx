"use client";
import { useState } from "react";
import type { EventView } from "../modules/competitions/service";
import { statusLabels, localStart } from "../modules/competitions/rules";
import { filterEvents } from "../modules/competitions/presentation";
import { EventList } from "./event-summary";

export function AdminEventList({ events }: { events: EventView[] }) {
  const [year, setYear] = useState("");
  const [status, setStatus] = useState("");
  const filtered = filterEvents(events, year, status);
  const years = [
    ...new Set(
      events.map((event) =>
        event.official
          ? event.year
          : Number(localStart(event.startsAt).slice(0, 4)),
      ),
    ),
  ].sort((a, b) => b - a);
  return (
    <section aria-labelledby="calendar-title">
      <h2 id="calendar-title">Calendario de competencias</h2>
      <div className="filter-grid">
        <div>
          <label htmlFor="event-year">Filtrar por año</label>
          <select
            id="event-year"
            value={year}
            onChange={(event) => setYear(event.target.value)}
          >
            <option value="">Todos los años</option>
            {years.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="event-status">Estado de competencia</label>
          <select
            id="event-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">Todos los estados</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="toolbar">
        <p aria-live="polite">
          {filtered.length} de {events.length} competencias
        </p>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setYear("");
            setStatus("");
          }}
        >
          Limpiar filtros
        </button>
      </div>
      {events.length > 0 && filtered.length === 0 ? (
        <p className="panel">
          No hay competencias que coincidan con los filtros.
        </p>
      ) : (
        <EventList events={filtered} administration />
      )}
    </section>
  );
}
