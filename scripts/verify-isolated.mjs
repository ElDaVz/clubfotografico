import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { Pool } from "pg";
import {
  S3Client,
  CreateBucketCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  DeleteBucketCommand,
} from "@aws-sdk/client-s3";

const originalNextEnv = await readFile("next-env.d.ts");
const tag = randomBytes(6).toString("hex");
const name = `club_verify_${tag}_test`;
const bucket = `club-verify-${tag}-test`;
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const connection = new URL(process.env.DATABASE_URL);
connection.pathname = `/${name}`;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
const storage = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  },
  forcePathStyle: true,
  maxAttempts: 1,
});
let databaseCreated = false,
  bucketCreated = false;
const env = {
  ...process.env,
  DATABASE_URL: connection.toString(),
  TEST_DATABASE_URL: connection.toString(),
  S3_BUCKET: bucket,
  NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
  NEXTAUTH_URL: "http://127.0.0.1:3100",
  PLAYWRIGHT_BASE_URL: "http://127.0.0.1:3100",
  NEXT_DIST_DIR: ".next-verification",
  NEXT_TELEMETRY_DISABLED: "1",
};
function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", args, { env, stdio: "inherit" });
    child.on("error", () =>
      reject(new Error("Could not start verification command")),
    );
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error("Verification command failed")),
    );
  });
}
try {
  await pool.query(`CREATE DATABASE "${name}"`);
  databaseCreated = true;
  await storage.send(new CreateBucketCommand({ Bucket: bucket }));
  bucketCreated = true;
  await run(["run", "db:migrate"]);
  await run(["test"]);
  await run(["run", "test:integration"]);
  await run(["run", "media:worker", "--", "--once"]);
  await run(["run", "build"]);
  await run(["run", "test:e2e"]);
  await run(["run", "test:preview"]);
} catch {
  console.error(
    "Isolated verification failed; check the command output above.",
  );
  process.exitCode = 1;
} finally {
  try {
    if (bucketCreated) {
      // Only this invocation's newly created bucket may be emptied.
      let listed;
      do {
        listed = await storage.send(
          new ListObjectsV2Command({ Bucket: bucket }),
        );
        if (listed.Contents?.length)
          await storage.send(
            new DeleteObjectsCommand({
              Bucket: bucket,
              Delete: { Objects: listed.Contents.map(({ Key }) => ({ Key })) },
            }),
          );
      } while (listed.IsTruncated);
      await storage.send(new DeleteBucketCommand({ Bucket: bucket }));
    }
  } catch {
    console.error("Temporary storage cleanup failed.");
    process.exitCode = 1;
  }
  try {
    if (databaseCreated) {
      await pool.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid <> pg_backend_pid()",
        [name],
      );
      await pool.query(`DROP DATABASE "${name}"`);
    }
  } catch {
    console.error("Temporary database cleanup failed.");
    process.exitCode = 1;
  }
  await pool.end();
  storage.destroy();
  if ((await readFile("next-env.d.ts", "utf8")).includes(".next-verification/"))
    await writeFile("next-env.d.ts", originalNextEnv);
  console.log(
    "Verification cleanup finished; development resources were preserved.",
  );
}
