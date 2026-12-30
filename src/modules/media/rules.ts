import { AppError, text } from "../../shared/errors";
export const MAX_BYTES = 35_000_000;
export const MAX_PIXELS = 100_000_000;
export const ORIGINAL_RETENTION_DAYS = 90;
export const technicalFields = {
  iso: "ISO",
  aperture: "Apertura",
  shutter: "Velocidad de obturación",
  focal: "Distancia focal",
  camera: "Cámara",
  lens: "Lente",
} as const;
export function photoDetails(input: { title?: unknown; technical?: unknown }) {
  const title = text(input.title, "Título", 120);
  const technical: Record<string, string> = {};
  if (
    input.technical !== undefined &&
    (!input.technical ||
      typeof input.technical !== "object" ||
      Array.isArray(input.technical))
  )
    throw new AppError("Datos técnicos inválidos.");
  const values = (input.technical ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(technicalFields)) {
    const value = values[key];
    if (value === undefined || value === "") continue;
    if (typeof value !== "string" || value.length > 100)
      throw new AppError("Dato técnico demasiado largo.");
    if (value.trim()) technical[key] = value.trim();
  }
  return { title, technical };
}
export function uploadSize(value: unknown) {
  const size = Number(value);
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES)
    throw new AppError("El JPEG debe pesar como máximo 35 MB.", 413);
  return size;
}
