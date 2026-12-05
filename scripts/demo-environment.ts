import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { developmentOrigin } from "./dev";
import {
  S3Client,
  CreateBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  DeleteBucketCommand,
} from "@aws-sdk/client-s3";

export class DemoError extends Error {}
export type DemoEnvironment = {
  version: 1;
  tag: string;
  testing?: true;
  databaseUrl: string;
  bucket: string;
  endpoint: string;
  region: string;
  accessKey: string;
  secretKey: string;
  sessionSecret: string;
  ownerToken: string;
  ready: boolean;
  info?: {
    admin: string;
    member: string;
    members?: { name: string; username: string; division: string }[];
    password: string;
    memberPassword?: string;
    year: number;
    events: { title: string; path: string }[];
    judges: { name: string; code: string }[];
    deliberation?: {
      eventId: string;
      judges: { name: string; code: string }[];
      projectionPath: string;
    };
  };
};
export function fixtureEventIds(value: Pick<DemoEnvironment, "info">) {
  return (value.info?.events ?? []).flatMap(({ path }) => {
    const match =
      /^\/(?:admin\/)?eventos\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})(?:\/juzgamiento)?$/.exec(
        path,
      );
    return match ? [match[1]] : [];
  });
}
export const demoDirectory = resolve(process.env.DEMO_DIRECTORY ?? ".demo");
const manifest = resolve(demoDirectory, "environment.json");
const marker = ".club-demo-owner";
const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);
function names(value: Pick<DemoEnvironment, "tag" | "testing">) {
  return {
    database: `club_demo_${value.tag}_${value.testing ? "demo_test" : "demo"}`,
    role: `club_demo_${value.tag}`,
    bucket: `club-demo-${value.tag}-${value.testing ? "demo-test" : "demo"}`,
  };
}

export function assertLocalUrl(value: string, protocols: string[]) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new DemoError("Invalid demo service URL.");
  }
  if (
    !protocols.includes(url.protocol) ||
    !loopback.has(url.hostname) ||
    url.search ||
    url.hash
  )
    throw new DemoError(
      "Demo services must use explicit loopback URLs without query parameters.",
    );
  return url;
}
export function assertDemoEnvironment(value: DemoEnvironment) {
  if (process.env.NODE_ENV === "production")
    throw new DemoError("Demo commands refuse NODE_ENV=production.");
  if (
    value.version !== 1 ||
    !/^[a-f0-9]{12}$/.test(value.tag) ||
    !/^[a-f0-9]{64}$/.test(value.ownerToken) ||
    (value.testing !== undefined && value.testing !== true)
  )
    throw new DemoError("Invalid demo ownership configuration.");
  const db = assertLocalUrl(value.databaseUrl, ["postgres:", "postgresql:"]);
  assertLocalUrl(value.endpoint, ["http:"]);
  const expected = names(value);
  if (
    db.pathname !== `/${expected.database}` ||
    db.username !== expected.role ||
    value.bucket !== expected.bucket ||
    !db.password ||
    !value.sessionSecret ||
    !value.accessKey ||
    !value.secretKey ||
    !value.region
  )
    throw new DemoError(
      "Refusing a destination that is not this demo's database and bucket.",
    );
}
// Public app origin is separate from the loopback-only database/storage destinations.
export function demoOrigin(
  value = process.env.NEXTAUTH_URL ?? developmentOrigin,
  localPort?: string,
) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new DemoError(
      "NEXTAUTH_URL debe ser una dirección HTTPS o HTTP de loopback.",
    );
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        loopback.has(url.hostname) &&
        (localPort === undefined || url.port === localPort)
      ))
  )
    throw new DemoError(
      localPort
        ? `NEXTAUTH_URL debe ser una dirección HTTPS o HTTP de loopback en el puerto ${localPort}, sin rutas ni credenciales.`
        : "NEXTAUTH_URL debe ser una dirección HTTPS o HTTP de loopback, sin rutas ni credenciales.",
    );
  return url.origin;
}

export function demoProcessEnvironment(
  value: DemoEnvironment,
): NodeJS.ProcessEnv {
  assertDemoEnvironment(value);
  return {
    ...process.env,
    NODE_ENV: "development",
    DATABASE_URL: value.databaseUrl,
    NEXTAUTH_URL: demoOrigin(),
    NEXTAUTH_SECRET: value.sessionSecret,
    S3_ENDPOINT: value.endpoint,
    S3_REGION: value.region,
    S3_BUCKET: value.bucket,
    S3_ACCESS_KEY_ID: value.accessKey,
    S3_SECRET_ACCESS_KEY: value.secretKey,
    NEXT_DIST_DIR: ".next",
    TRUST_PROXY: "false",
    NEXT_TELEMETRY_DISABLED: "1",
  };
}
function storage(value: DemoEnvironment) {
  return new S3Client({
    endpoint: value.endpoint,
    region: value.region,
    forcePathStyle: true,
    maxAttempts: 1,
    credentials: {
      accessKeyId: value.accessKey,
      secretAccessKey: value.secretKey,
    },
  });
}
export async function saveDemo(value: DemoEnvironment, exclusive = false) {
  assertDemoEnvironment(value);
  await mkdir(demoDirectory, { recursive: true, mode: 0o700 });
  await writeFile(manifest, JSON.stringify(value, null, 2) + "\n", {
    mode: 0o600,
    flag: exclusive ? "wx" : "w",
  });
}
export async function loadDemo() {
  const value = JSON.parse(await readFile(manifest, "utf8")) as DemoEnvironment;
  assertDemoEnvironment(value);
  return value;
}
export async function demoExists() {
  try {
    await readFile(manifest);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}
export async function acquireDemoLock(name: "operation" | "running") {
  await mkdir(demoDirectory, { recursive: true, mode: 0o700 });
  const path = resolve(demoDirectory, `${name}.json`);
  try {
    const prior = JSON.parse(await readFile(path, "utf8")) as { pid: number };
    if (!Number.isSafeInteger(prior.pid) || prior.pid < 1)
      throw new DemoError("Invalid demo lock. Refusing to replace it.");
    try {
      process.kill(prior.pid, 0);
      throw new DemoError("Stop the running demo command before continuing.");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
    await unlink(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await writeFile(path, JSON.stringify({ pid: process.pid }), {
    flag: "wx",
    mode: 0o600,
  });
  return () => unlink(path);
}
function sourceDatabase() {
  const url = assertLocalUrl(process.env.DATABASE_URL ?? "", [
    "postgres:",
    "postgresql:",
  ]);
  return new Pool({
    connectionString: url.toString(),
    connectionTimeoutMillis: 5000,
  });
}
export async function provisionDemo() {
  if (await demoExists())
    throw new DemoError(
      "A demo already exists. Use npm run demo or explicitly reset it.",
    );
  const source = assertLocalUrl(process.env.DATABASE_URL ?? "", [
    "postgres:",
    "postgresql:",
  ]);
  const tag = randomBytes(6).toString("hex");
  const testing = process.env.DEMO_TESTING === "1" ? true : undefined;
  const expected = names({ tag, testing });
  source.pathname = `/${expected.database}`;
  source.username = expected.role;
  source.password = randomBytes(32).toString("hex");
  const value: DemoEnvironment = {
    version: 1,
    tag,
    testing,
    databaseUrl: source.toString(),
    bucket: expected.bucket,
    endpoint: process.env.S3_ENDPOINT ?? "",
    region: process.env.S3_REGION ?? "",
    accessKey: process.env.S3_ACCESS_KEY_ID ?? "",
    secretKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    ownerToken: randomBytes(32).toString("hex"),
    sessionSecret: randomBytes(32).toString("hex"),
    ready: false,
  };
  assertDemoEnvironment(value);
  // Reserve the manifest before provisioning, so an interrupted setup remains identifiable.
  await saveDemo(value, true);
  const pool = sourceDatabase(),
    s3 = storage(value);
  try {
    // Names and passwords are generated hex, never untrusted SQL identifiers.
    await pool.query(
      `CREATE ROLE "${expected.role}" LOGIN PASSWORD '${source.password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`,
    );
    await pool.query(
      `COMMENT ON ROLE "${expected.role}" IS '${value.ownerToken}'`,
    );
    await pool.query(
      `CREATE DATABASE "${expected.database}" OWNER "${expected.role}"`,
    );
    await pool.query(
      `REVOKE ALL ON DATABASE "${expected.database}" FROM PUBLIC`,
    );
    const target = new Pool({
      connectionString: value.databaseUrl,
      connectionTimeoutMillis: 5000,
    });
    try {
      await target.query(
        "CREATE TABLE _demo_environment (owner_token text PRIMARY KEY)",
      );
      await target.query("INSERT INTO _demo_environment VALUES ($1)", [
        value.ownerToken,
      ]);
    } finally {
      await target.end();
    }
    await s3.send(new CreateBucketCommand({ Bucket: value.bucket }));
    await s3.send(
      new PutObjectCommand({
        Bucket: value.bucket,
        Key: marker,
        Body: value.ownerToken,
      }),
    );
    return value;
  } finally {
    await pool.end();
    s3.destroy();
  }
}
export async function verifyDemoOwnership(value: DemoEnvironment) {
  assertDemoEnvironment(value);
  const pool = new Pool({
    connectionString: value.databaseUrl,
    connectionTimeoutMillis: 5000,
  });
  const s3 = storage(value);
  try {
    const result = await pool.query(
      "SELECT owner_token FROM _demo_environment",
    );
    const object = await s3.send(
      new GetObjectCommand({ Bucket: value.bucket, Key: marker }),
    );
    if (
      result.rows.length !== 1 ||
      result.rows[0].owner_token !== value.ownerToken ||
      (await object.Body?.transformToString()) !== value.ownerToken
    )
      throw new DemoError(
        "Demo ownership markers do not match. No data was changed.",
      );
  } finally {
    await pool.end();
    s3.destroy();
  }
}
export async function removeDemo(value: DemoEnvironment) {
  assertDemoEnvironment(value);
  // The provisioning connection must point to the same local server, never a
  // database selected from the manifest or a remote production connection.
  const source = assertLocalUrl(process.env.DATABASE_URL ?? "", [
    "postgres:",
    "postgresql:",
  ]);
  const target = new URL(value.databaseUrl);
  if (
    source.host !== target.host ||
    source.pathname === target.pathname ||
    source.username === target.username ||
    process.env.S3_ENDPOINT !== value.endpoint
  )
    throw new DemoError(
      "Demo reset requires the original local provisioning services.",
    );
  const pool = sourceDatabase(),
    s3 = storage(value);
  try {
    const { database: name, role } = names(value);
    const owner = await pool.query(
      "SELECT shobj_description(oid,'pg_authid') AS token FROM pg_roles WHERE rolname=$1",
      [role],
    );
    const db = await pool.query(
      "SELECT pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=$1",
      [name],
    );
    if (
      (owner.rows.length && owner.rows[0].token !== value.ownerToken) ||
      (db.rows.length && (db.rows[0].owner !== role || !owner.rows.length))
    )
      throw new DemoError(
        "Demo database ownership does not match. Nothing was removed.",
      );
    let bucketExists = true;
    try {
      const object = await s3.send(
        new GetObjectCommand({ Bucket: value.bucket, Key: marker }),
      );
      if ((await object.Body?.transformToString()) !== value.ownerToken)
        throw new DemoError(
          "Demo bucket ownership does not match. Nothing was removed.",
        );
    } catch (error) {
      // A missing marker on an existing bucket is NOT proof of ownership.
      if ((error as { name?: string }).name !== "NoSuchBucket") throw error;
      bucketExists = false;
    }
    if (value.ready && db.rows.length) {
      const check = new Pool({
        connectionString: value.databaseUrl,
        connectionTimeoutMillis: 5000,
      });
      try {
        const rows = await check.query(
          "SELECT owner_token FROM _demo_environment",
        );
        if (
          rows.rows.length !== 1 ||
          rows.rows[0].owner_token !== value.ownerToken
        )
          throw new DemoError(
            "Demo database marker does not match. Nothing was removed.",
          );
      } finally {
        await check.end();
      }
    }
    if (bucketExists) {
      let listed;
      do {
        listed = await s3.send(
          new ListObjectsV2Command({ Bucket: value.bucket }),
        );
        if (listed.Contents?.length)
          await s3.send(
            new DeleteObjectsCommand({
              Bucket: value.bucket,
              Delete: { Objects: listed.Contents.map(({ Key }) => ({ Key })) },
            }),
          );
      } while (listed.IsTruncated);
      await s3.send(new DeleteBucketCommand({ Bucket: value.bucket }));
    }
    if (db.rows.length) {
      await pool.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()",
        [name],
      );
      await pool.query(`DROP DATABASE "${name}"`);
    }
    if (owner.rows.length) await pool.query(`DROP ROLE "${role}"`);
    await unlink(manifest);
  } finally {
    await pool.end();
    s3.destroy();
  }
}
