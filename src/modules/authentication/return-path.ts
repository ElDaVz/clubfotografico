const notices: Record<string, string> = {
  "/mi-cuenta": "Ingresa para ver tu cuenta.",
  "/eventos": "Ingresa para ver los eventos del club.",
  "/tablas": "Ingresa para ver la liga.",
};
const eventPath = /^\/eventos\/[a-f0-9-]{36}$/i;

/** Only known member pages, so a link can never send anyone elsewhere. */
export function loginReturnPath(value: unknown): string {
  return typeof value === "string" &&
    (Object.hasOwn(notices, value) || eventPath.test(value))
    ? value
    : "/mi-cuenta";
}

/** Explains why the login appeared; nothing when it was opened directly. */
export function loginNotice(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (eventPath.test(value)) return "Ingresa para abrir este evento.";
  return Object.hasOwn(notices, value) ? notices[value] : null;
}
