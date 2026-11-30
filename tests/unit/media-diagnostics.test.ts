import { describe, expect, it } from "vitest";
import { mediaDiagnostic } from "../../src/modules/media/diagnostics";

describe("MED-13 safe diagnostics", () => {
  it.each([
    ["ECONNREFUSED", "conexión rechazada"],
    ["28P01", "autenticación rechazada"],
    ["42P01", "migraciones pendientes"],
    ["42703", "migraciones pendientes"],
    ["NoSuchKey", "archivo no encontrado"],
    ["AccessDenied", "acceso al almacenamiento rechazado"],
  ])(
    "recognizes %s through nested causes without leaking SDK details",
    (code, category) => {
      const error = {
        message: "secret-url-password",
        cause: new AggregateError([{ code, request: "secret" }]),
      };
      expect(mediaDiagnostic(error)).toEqual({ code, category });
    },
  );
  it("recognizes safe HTTP-only storage failures without their SDK payload", () => {
    expect(
      mediaDiagnostic({
        $metadata: { httpStatusCode: 403 },
        message: "secret",
      }),
    ).toEqual({
      category: "acceso al almacenamiento rechazado",
      code: "AccessDenied",
    });
    expect(
      mediaDiagnostic({ $metadata: { httpStatusCode: 404 }, message: "secret" })
        .code,
    ).toBe("NotFound");
  });
  it("discards unknown codes and terminates on circular causes", () => {
    const error: { code: string; cause?: unknown } = { code: "secret" };
    error.cause = error;
    expect(mediaDiagnostic(error)).toEqual({
      category: "fallo no identificado",
      code: "UNKNOWN",
    });
  });
});
