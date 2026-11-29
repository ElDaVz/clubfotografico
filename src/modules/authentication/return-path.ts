export function eventReturnPath(value: unknown): string {
  return typeof value === "string" && /^\/eventos\/[a-f0-9-]{36}$/i.test(value)
    ? value
    : "/mi-cuenta";
}
