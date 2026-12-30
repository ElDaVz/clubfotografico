import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/health/route";
import { closeDatabase, database } from "../../src/shared/db";
import { prepareTestDatabase } from "../database";

beforeAll(prepareTestDatabase);
afterAll(closeDatabase);

it("reports whether the database can serve requests without exposing the cause", async () => {
  const healthy = await GET();
  expect(healthy.status).toBe(200);
  expect(await healthy.json()).toEqual({ status: "ok" });

  const execute = vi
    .spyOn(database(), "execute")
    .mockRejectedValueOnce(new Error("password authentication failed"));
  const unavailable = await GET();
  execute.mockRestore();
  expect(unavailable.status).toBe(503);
  expect(await unavailable.json()).toEqual({ status: "unavailable" });
});
