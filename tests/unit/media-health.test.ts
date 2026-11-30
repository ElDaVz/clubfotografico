import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const dependencies = vi.hoisted(() => ({
  query: vi.fn(),
  storage: vi.fn(),
  configured: vi.fn(),
}));
vi.mock("../../src/shared/db", () => ({
  database: () => ({ execute: dependencies.query }),
}));
vi.mock("../../src/modules/media/storage", () => ({
  storageClient: () => ({ send: dependencies.storage }),
  storageConfigured: dependencies.configured,
}));
import { checkMediaDependencies } from "../../src/modules/media/health";
beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "not-printed-secret-url");
  vi.stubEnv("S3_BUCKET", "isolated-test");
  dependencies.configured.mockReturnValue(true);
  dependencies.query.mockResolvedValue({ rows: [] });
  dependencies.storage.mockResolvedValue({});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
describe("DEV-22 worker preflight", () => {
  it("checks authenticated storage even when no work exists", async () => {
    await checkMediaDependencies();
    expect(dependencies.query).toHaveBeenCalledOnce();
    expect(dependencies.storage).toHaveBeenCalledOnce();
  });
  it("reports missing configuration before connecting", async () => {
    dependencies.configured.mockReturnValue(false);
    await expect(checkMediaDependencies()).rejects.toThrow("MISSING_CONFIG");
    expect(dependencies.query).not.toHaveBeenCalled();
  });
  it.each(["ECONNREFUSED", "28P01", "42703"])(
    "reports database %s without its connection string",
    async (code) => {
      dependencies.query.mockRejectedValue({
        code,
        message: "postgres://secret-password",
      });
      const error = await checkMediaDependencies().catch(
        (error: Error) => error,
      );
      expect(error).toHaveProperty("message", expect.stringContaining(code));
      expect(error).toHaveProperty(
        "message",
        expect.not.stringContaining("secret-password"),
      );
      expect(dependencies.storage).not.toHaveBeenCalled();
    },
  );
  it("reports only the allowlisted storage diagnosis", async () => {
    dependencies.storage.mockRejectedValue({
      name: "AccessDenied",
      message: "secret-sdk-request",
    });
    await expect(checkMediaDependencies()).rejects.toThrow(
      "Almacenamiento: acceso al almacenamiento rechazado [AccessDenied].",
    );
  });
});
