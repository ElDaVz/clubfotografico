import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { beforeAll, expect, it } from "vitest";
import { configureTestDatabase } from "../database";
import {
  assertDemoEnvironment,
  type DemoEnvironment,
} from "../../scripts/demo-environment";

beforeAll(configureTestDatabase);
it("provisions and seeds an isolated demo, refuses unsafe resets, and removes only its owned test resources", async () => {
  if (!process.env.S3_BUCKET?.endsWith("-test"))
    throw new Error("Demo verification requires test-only storage");
  const directory = resolve(
    "test-results",
    `demo-safety-${randomBytes(6).toString("hex")}`,
  );
  await mkdir(directory, { recursive: true });
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: process.env.TEST_DATABASE_URL!,
    DEMO_DIRECTORY: directory,
    DEMO_TESTING: "1",
    NEXTAUTH_URL: "http://127.0.0.1:3100",
  };
  function command(...args: string[]) {
    return new Promise<{ code: number | null; output: string }>(
      (done, reject) => {
        const child = spawn(
          process.execPath,
          ["--import", "tsx", "scripts/demo.ts", ...args],
          { env },
        );
        let output = "";
        child.stdout.on("data", (data: Buffer) => {
          output += data.toString();
        });
        child.stderr.on("data", (data: Buffer) => {
          output += data.toString();
        });
        child.once("error", reject);
        child.once("exit", (code) => done({ code, output }));
      },
    );
  }
  const source = new Pool({ connectionString: env.DATABASE_URL });
  const s3 = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    },
  });
  const key = `demo-safety-${randomBytes(12).toString("hex")}`;
  let configuration: DemoEnvironment | undefined;
  try {
    const before = await source.query(
      "SELECT count(*)::int AS count FROM members",
    );
    await s3.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        Body: "source test bucket sentinel",
      }),
    );
    const setup = await command("setup");
    expect(setup.code, setup.code === 0 ? undefined : setup.output).toBe(0);
    const path = resolve(directory, "environment.json");
    const original = await readFile(path, "utf8");
    configuration = JSON.parse(original) as DemoEnvironment;
    assertDemoEnvironment(configuration);
    expect(configuration.databaseUrl).not.toBe(env.DATABASE_URL);
    expect(configuration.bucket).not.toBe(env.S3_BUCKET);
    expect(configuration.ready).toBe(true);
    const demo = new Pool({ connectionString: configuration.databaseUrl });
    try {
      expect(
        (
          await demo.query(
            "SELECT rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname=current_user",
          )
        ).rows[0],
      ).toEqual({ rolsuper: false, rolcreatedb: false, rolcreaterole: false });
      expect(
        (await demo.query("SELECT count(*)::int AS count FROM entries")).rows[0]
          .count,
      ).toBe(164);
      expect(
        (
          await demo.query(
            "SELECT count(*)::int AS count FROM media_files WHERE state='accepted' AND judging_ready",
          )
        ).rows[0].count,
      ).toBe(164); // Every entry; event banners have no judging copy.
      const banners = (
        await demo.query(
          "SELECT id,banner_id FROM events WHERE banner_id IS NOT NULL ORDER BY id",
        )
      ).rows as { id: string; banner_id: string }[];
      expect(banners).toHaveLength(4);
      expect(banners.every((e) => e.banner_id)).toBe(true);
      const history = (
        await demo.query("SELECT * FROM judging_events ORDER BY event_id")
      ).rows;
      // Simulate a sandbox created by the earlier fixture version, without
      // modifying its results, existing user banners or login credentials.
      await demo.query("UPDATE events SET banner_id=NULL WHERE id=$1", [
        banners[0].id,
      ]);
      const upgraded = await command("images");
      expect(
        upgraded.code,
        upgraded.code === 0 ? undefined : upgraded.output,
      ).toBe(0);
      const after = (
        await demo.query(
          "SELECT id,banner_id FROM events WHERE id = ANY($1::uuid[]) ORDER BY id",
          [banners.map((e) => e.id)],
        )
      ).rows;
      expect(after[0].banner_id).not.toBe(banners[0].banner_id);
      expect(after.slice(1)).toEqual(banners.slice(1));
      expect(
        (await demo.query("SELECT * FROM judging_events ORDER BY event_id"))
          .rows,
      ).toEqual(history);
      expect((await command("images")).code).toBe(0);
      expect(
        (await demo.query("SELECT count(*)::int AS count FROM media_files"))
          .rows[0].count,
      ).toBe(169); // Only the cleared manifest event is backfilled, not past jornadas.
      expect(
        (
          await demo.query(
            "SELECT count(*)::int AS count FROM point_movements WHERE kind='monthly'",
          )
        ).rows[0].count,
      ).toBe(12);
      expect(
        (
          await demo.query(
            "SELECT count(*)::int AS count FROM judging_events WHERE state='active'",
          )
        ).rows[0].count,
      ).toBe(1);
      const annual = (
        await demo.query(
          "SELECT e.id FROM events e JOIN judging_events j ON j.event_id=e.id WHERE e.kind='annual' AND j.state='finished' AND jsonb_array_length(j.completed)=3",
        )
      ).rows;
      // The gala is judged and waits for the administrator to publish it.
      expect(annual).toHaveLength(1);
      expect(
        (await demo.query("SELECT event_id FROM annual_publications")).rows,
      ).toEqual([]);
      const open = (
        await demo.query(
          "SELECT e.id,e.starts_at FROM events e JOIN judging_events j ON j.event_id=e.id WHERE e.kind='league' AND j.state='preparing'",
        )
      ).rows;
      expect(open).toHaveLength(1);
      expect(open[0].starts_at.getTime()).toBeGreaterThan(Date.now());
      expect(open[0].starts_at.getTime()).toBeLessThanOrEqual(
        Date.now() + 2 * 60 * 60 * 1000,
      );
      expect(
        (
          await demo.query(
            "SELECT count(*)::int AS count FROM entries WHERE event_id=$1",
            [open[0].id],
          )
        ).rows[0].count,
      ).toBe(0);
      const deliberation = configuration.info!.deliberation!;
      expect(deliberation.judges).toHaveLength(3);
      expect(deliberation.projectionPath).toMatch(
        new RegExp(`^/proyeccion/${deliberation.eventId}#.+`),
      );
      const [award] = (
        await demo.query(
          "SELECT candidates,winner_id FROM monthly_awards WHERE event_id=$1",
          [deliberation.eventId],
        )
      ).rows;
      expect(award.candidates).toHaveLength(4);
      expect(award.winner_id).toBeNull();
      expect(
        (
          await demo.query(
            "SELECT completed FROM judging_events WHERE event_id=$1",
            [deliberation.eventId],
          )
        ).rows[0].completed.sort(),
      ).toEqual(["A", "B", "C", "Master"]);
      expect(
        (
          await demo.query(
            "SELECT event_id FROM league_postings WHERE event_id=$1",
            [deliberation.eventId],
          )
        ).rows,
      ).toEqual([]);
      expect(configuration.info?.members).toHaveLength(8);
      expect(configuration.info?.memberPassword).toBeTruthy();
      expect(configuration.info?.memberPassword).not.toBe(
        configuration.info?.password,
      );
      expect(configuration.info?.judges).toHaveLength(3);
    } finally {
      await demo.end();
    }
    const exercise = await new Promise<{ code: number | null; output: string }>(
      (done, reject) => {
        const child = spawn(
          process.execPath,
          [
            "--import",
            "tsx",
            "--input-type=module",
            "-e",
            `
        import assert from "node:assert/strict";
        import { readFile } from "node:fs/promises";
        import { authenticate } from "./src/modules/authentication/service.ts";
        import { database, closeDatabase } from "./src/shared/db/index.ts";
        import { judgeLogin } from "./src/modules/judging/access.ts";
        import { readJudging, adminAction } from "./src/modules/judging/service.ts";
        const config = JSON.parse(await readFile(process.env.DEMO_DIRECTORY + "/environment.json", "utf8"));
        Object.assign(process.env, { DATABASE_URL: config.databaseUrl, NEXTAUTH_SECRET: config.sessionSecret });
        const admin = await authenticate(config.info.admin, config.info.password, "demo-deliberation-test");
        const fixture = config.info.deliberation;
        const id = fixture.eventId;
        const projector = { kind: "projection", code: fixture.projectionPath.split("#")[1] };
        try {
          let view = await readJudging(id, { kind: "admin", claims: admin });
          assert.equal(view.state, "active");
          assert.equal(view.monthly.candidates.length, 4);
          assert.equal(view.monthly.winnerId, null);
          await assert.rejects(adminAction(admin, id, { action: "finish", revision: view.revision }));
          await adminAction(admin, id, { action: "monthly-present", revision: view.revision,
            entryId: view.monthly.candidates[1].id, inspecting: true });
          assert.equal((await readJudging(id, projector)).monthly.focusedId, view.monthly.candidates[1].id);
          view = await readJudging(id, { kind: "admin", claims: admin });
          for (const judge of fixture.judges) {
            const [firstName, lastName] = judge.name.split(" ");
            const login = await judgeLogin({ firstName, lastName, code: judge.code }, "demo-deliberation-test");
            assert.ok(login.token);
            const judgeView = await readJudging(id, { kind: "judge", claims: { id: login.assignmentId, version: 1 } });
            assert.equal(judgeView.monthly.candidates.length, 4);
            assert.equal(JSON.stringify(judgeView).includes("Horizonte"), false);
          }
          assert.equal((await readJudging(id, projector)).monthly.candidates.length, 4);
          await adminAction(admin, id, { action: "monthly-select", revision: view.revision, entryId: view.monthly.candidates[0].id, confirm: true });
          view = await readJudging(id, { kind: "admin", claims: admin });
          await adminAction(admin, id, { action: "finish", revision: view.revision });
          view = await readJudging(id, { kind: "admin", claims: admin });
          assert.equal(view.state, "finished");
          await assert.rejects(adminAction(admin, id, { action: "finish", revision: view.revision }));
        } finally { await closeDatabase(); }
      `,
          ],
          { env },
        );
        let output = "";
        child.stdout.on("data", (data) => {
          output += data.toString();
        });
        child.stderr.on("data", (data) => {
          output += data.toString();
        });
        child.once("error", reject);
        child.once("exit", (code) => done({ code, output }));
      },
    );
    expect(exercise.code, exercise.output).toBe(0);
    const finishedDemo = new Pool({
      connectionString: configuration.databaseUrl,
    });
    try {
      expect(
        (await finishedDemo.query("SELECT event_id FROM league_postings")).rows,
      ).toHaveLength(13); // 11 past jornadas, jornada 1 and this deliberation.
      expect(
        (
          await finishedDemo.query(
            "SELECT id FROM point_movements WHERE kind='monthly'",
          )
        ).rows,
      ).toHaveLength(13); // 11 past jornadas, jornada 1 and this deliberation.
    } finally {
      await finishedDemo.end();
    }
    expect((await command("setup")).code).toBe(1);
    expect((await command("reset")).code).toBe(1);
    await writeFile(
      path,
      JSON.stringify({ ...configuration, bucket: env.S3_BUCKET }),
      { mode: 0o600 },
    );
    try {
      expect((await command("reset", "--confirm")).code).toBe(1);
    } finally {
      await writeFile(path, original, { mode: 0o600 });
    }
    expect(
      (await source.query("SELECT count(*)::int AS count FROM members")).rows,
    ).toEqual(before.rows);
    expect(
      await (
        await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
      ).Body!.transformToString(),
    ).toBe("source test bucket sentinel");
    expect((await command("reset", "--confirm")).code).toBe(0);
    expect(
      (
        await source.query("SELECT datname FROM pg_database WHERE datname=$1", [
          new URL(configuration.databaseUrl).pathname.slice(1),
        ])
      ).rows,
    ).toEqual([]);
    expect(
      (
        await source.query("SELECT rolname FROM pg_roles WHERE rolname=$1", [
          `club_demo_${configuration.tag}`,
        ])
      ).rows,
    ).toEqual([]);
    // The next preparation restores the baseline, with new credentials and resource ownership.
    expect((await command("setup")).code).toBe(0);
    const fresh = JSON.parse(
      await readFile(resolve(directory, "environment.json"), "utf8"),
    ) as DemoEnvironment;
    expect(fresh.tag).not.toBe(configuration.tag);
    expect(fresh.sessionSecret).not.toBe(configuration.sessionSecret);
    expect(fresh.info?.password).not.toBe(configuration.info?.password);
    // Three current jornadas and the previous season's annual jornada.
    expect(
      new Set(
        fresh.info?.events
          .map((event) =>
            event.path.split("/").find((part) => /^[a-f0-9-]{36}$/.test(part)),
          )
          .filter(Boolean),
      ).size,
    ).toBe(4);
  } finally {
    await cleanup();
  }
  async function cleanup() {
    // The normal user demo uses a different directory.
    try {
      await readFile(resolve(directory, "environment.json"));
      expect((await command("reset", "--confirm")).code).toBe(0);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    } finally {
      await s3.send(
        new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
      );
      await source.end();
      s3.destroy();
    }
  }
}, 120_000);
