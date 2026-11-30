// Never return messages, URLs, arbitrary codes or SDK request metadata.
const categories = {
  ECONNREFUSED: "conexión rechazada",
  ECONNRESET: "conexión interrumpida",
  ENOTFOUND: "servidor no disponible",
  ETIMEDOUT: "tiempo de conexión agotado",
  TimeoutError: "tiempo de conexión agotado",
  AbortError: "operación interrumpida",
  "28P01": "autenticación rechazada",
  "28000": "autenticación rechazada",
  "3D000": "base de datos inexistente",
  "42P01": "migraciones pendientes",
  "42703": "migraciones pendientes",
  AccessDenied: "acceso al almacenamiento rechazado",
  InvalidAccessKeyId: "autenticación del almacenamiento rechazada",
  SignatureDoesNotMatch: "autenticación del almacenamiento rechazada",
  ServiceUnavailable: "servicio no disponible",
  NoSuchBucket: "bucket no disponible",
  NoSuchKey: "archivo no encontrado",
  NotFound: "archivo no encontrado",
} as const;
export function mediaDiagnostic(error: unknown): {
  category: string;
  code: string;
} {
  const pending: unknown[] = [error];
  const seen = new Set<unknown>();
  while (pending.length && seen.size < 20) {
    const item = pending.shift();
    if (!item || typeof item !== "object" || seen.has(item)) continue;
    seen.add(item);
    const value = item as {
      code?: unknown;
      name?: unknown;
      cause?: unknown;
      errors?: unknown;
      $metadata?: { httpStatusCode?: unknown };
    };
    for (const key of [value.code, value.name]) {
      if (typeof key === "string" && Object.hasOwn(categories, key))
        return {
          category: categories[key as keyof typeof categories],
          code: key,
        };
    }
    // HEAD responses may omit the XML error body and only supply HTTP status.
    if (value.$metadata?.httpStatusCode === 403)
      return { category: categories.AccessDenied, code: "AccessDenied" };
    if (value.$metadata?.httpStatusCode === 404)
      return { category: categories.NotFound, code: "NotFound" };
    pending.push(value.cause);
    if (Array.isArray(value.errors)) pending.push(...value.errors);
  }
  return { category: "fallo no identificado", code: "UNKNOWN" };
}
