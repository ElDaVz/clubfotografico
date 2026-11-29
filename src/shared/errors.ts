export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function text(value: unknown, label: string, max = 128): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new AppError(`${label}: valor inválido.`);
  }
  return value.trim();
}

export function uuid(value: unknown): string {
  const result = text(value, "Identificador", 36);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      result,
    )
  ) {
    throw new AppError("Identificador inválido.");
  }
  return result;
}
