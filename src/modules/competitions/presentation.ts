import { localStart } from "./rules";
import type { EventView } from "./service";

export function filterEvents(
  events: EventView[],
  year: string,
  status: string,
) {
  return events.filter(
    (event) =>
      (!year ||
        String(
          event.official
            ? event.year
            : Number(localStart(event.startsAt).slice(0, 4)),
        ) === year) &&
      (!status || event.status === status),
  );
}
export function upcomingEvent(events: EventView[]) {
  return (
    events
      .filter((event) => event.status === "announced")
      .sort(
        (left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt),
      )[0] ?? null
  );
}
