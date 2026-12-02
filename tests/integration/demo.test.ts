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
      ).toBe(42);
      expect(
        (
          await demo.query(
            "SELECT count(*)::int AS count FROM media_files WHERE state='accepted' AND judging_ready",
          )
        ).rows[0].count,
      ).toBe(47);
      const banners = (
        await demo.query("SELECT id,banner_id FROM events ORDER BY id")
      ).rows as { id: string; banner_id: string }[];
      expect(banners).toHaveLength(5);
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
        await demo.query("SELECT id,banner_id FROM events ORDER BY id")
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
      ).toBe(48);
      expect(
        (
          await demo.query(
            "SELECT count(*)::int AS count FROM point_movements WHERE kind='monthly'",
          )
        ).rows[0].count,
      ).toBe(2);
      expect(
        (
          await demo.query(
            "SELECT count(*)::int AS count FROM judging_events WHERE state='active'",
          )
        ).rows[0].count,
      ).toBe(1);
      expect(
        (
          await demo.query(
            "SELECT completed FROM judging_events WHERE state='active'",
          )
        ).rows[0].completed,
      ).toHaveLength(4);
    } finally {
      await demo.end();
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
