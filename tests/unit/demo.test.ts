import { afterEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import {
  assertDemoEnvironment,
  assertLocalUrl,
  demoProcessEnvironment,
  demoOrigin,
  fixtureEventIds,
  type DemoEnvironment,
} from "../../scripts/demo-environment";
import { demoImage, demoSchedule } from "../../scripts/demo-fixtures";

const configuration: DemoEnvironment = {
  version: 1,
  tag: "012345abcdef",
  databaseUrl:
    "postgresql://club_demo_012345abcdef:synthetic@127.0.0.1:5432/club_demo_012345abcdef_demo",
  bucket: "club-demo-012345abcdef-demo",
  endpoint: "http://127.0.0.1:8333",
  region: "us-east-1",
  accessKey: "synthetic",
  secretKey: "synthetic",
  ownerToken: "a".repeat(64),
  sessionSecret: "b".repeat(64),
  ready: false,
};
afterEach(() => vi.unstubAllEnvs());
it("accepts only exact sandbox names, role, ownership proof and loopback services", () => {
  expect(() => assertDemoEnvironment(configuration)).not.toThrow();
  for (const change of [
    {
      databaseUrl: configuration.databaseUrl.replace(
        "club_demo_012345abcdef_demo",
        "clubfotografico",
      ),
    },
    {
      databaseUrl: configuration.databaseUrl.replace(
        "club_demo_012345abcdef:",
        "admin:",
      ),
    },
    {
      databaseUrl: configuration.databaseUrl.replace(
        "127.0.0.1",
        "production.example.com",
      ),
    },
    { endpoint: "https://production.example.com" },
    { bucket: "club-private" },
    { ownerToken: "" },
    { tag: "';drop database" },
  ])
    expect(() =>
      assertDemoEnvironment({ ...configuration, ...change }),
    ).toThrow();
  vi.stubEnv("NODE_ENV", "production");
  expect(() => assertDemoEnvironment(configuration)).toThrow(/production/);
});
it("rejects URL tricks, query parameters and unsupported service protocols", () => {
  for (const value of [
    "http://127.0.0.1.evil.example",
    "http://example.com@evil.example",
    "http://localhost:8333?bucket=real",
    "file:///tmp/storage",
    "invalid",
  ])
    expect(() => assertLocalUrl(value, ["http:"])).toThrow();
});
it("overrides inherited database, storage, auth and proxy settings without mutating the parent environment", () => {
  vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
  vi.stubEnv("DATABASE_URL", "postgresql://normal-development");
  vi.stubEnv("S3_BUCKET", "normal-development");
  vi.stubEnv("TRUST_PROXY", "true");
  const env = demoProcessEnvironment(configuration);
  expect(env.DATABASE_URL).toBe(configuration.databaseUrl);
  expect(env.S3_BUCKET).toBe(configuration.bucket);
  expect(env.NEXTAUTH_URL).toBe("http://localhost:3000");
  expect(env.TRUST_PROXY).toBe("false");
  expect(env.NEXT_DIST_DIR).toBe(".next");
  expect(process.env.DATABASE_URL).toBe("postgresql://normal-development");
});
it("generates decodable portrait, landscape, square and panoramic JPEGs without author metadata", async () => {
  const dimensions = [];
  for (let i = 0; i < 4; i++) {
    const bytes = await demoImage(i);
    const metadata = await sharp(bytes).metadata();
    await sharp(bytes).stats();
    expect(metadata.format).toBe("jpeg");
    expect(metadata.exif).toBeUndefined();
    dimensions.push([metadata.width, metadata.height]);
  }
  expect(dimensions).toEqual([
    [1200, 800],
    [800, 1200],
    [1000, 1000],
    [1600, 600],
  ]);
});

it("extracts only fixture event identifiers from known route shapes", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const info = {
    admin: "",
    member: "",
    password: "",
    year: 2026,
    judges: [],
    events: [
      { title: "Event", path: `/admin/eventos/${id}/juzgamiento` },
      { title: "Upload", path: `/eventos/${id}` },
      { title: "Not an event", path: "/../../.env" },
    ],
  };
  expect(fixtureEventIds({ info })).toEqual([id, id]);
});

it("accepts an explicit HTTPS tunnel origin without relaxing local storage rules", () => {
  expect(demoOrigin("https://club-demo.example.com/")).toBe(
    "https://club-demo.example.com",
  );
  for (const url of [
    "http://public.example.com",
    "https://user:password@example.com",
    "https://example.com/path",
    "https://example.com?x=1",
    "https://example.com/#secret",
    "file:///tmp/site",
    "invalid",
  ])
    expect(() => demoOrigin(url)).toThrow();
  vi.stubEnv("NEXTAUTH_URL", "https://club-demo.example.com");
  const env = demoProcessEnvironment(configuration);
  expect(env.NEXTAUTH_URL).toBe("https://club-demo.example.com");
  expect(env.DATABASE_URL).toBe(configuration.databaseUrl);
  expect(env.S3_ENDPOINT).toBe(configuration.endpoint);
});

it("preserves the verifier's loopback origin while the interactive launcher requires port 3000", () => {
  vi.stubEnv("NEXTAUTH_URL", "http://127.0.0.1:3100");
  const env = demoProcessEnvironment(configuration);
  expect(env.NEXTAUTH_URL).toBe("http://127.0.0.1:3100");
  expect(env.DATABASE_URL).toBe(configuration.databaseUrl);
  expect(env.S3_ENDPOINT).toBe(configuration.endpoint);
  expect(() => demoOrigin(undefined, "3000")).toThrow(/3000/);
  expect(demoOrigin("http://localhost:3000", "3000")).toBe(
    "http://localhost:3000",
  );
  expect(demoOrigin("https://club-demo.example.com", "3000")).toBe(
    "https://club-demo.example.com",
  );
});

it("keeps the open demo two hours ahead in Guatemala, including December and year rollover", () => {
  for (const input of [
    "2026-12-04T18:00:00Z",
    "2026-12-31T23:00:00Z",
    "2027-01-01T05:30:00Z",
    "2027-01-01T07:00:00Z",
  ]) {
    const now = new Date(input);
    const schedule = demoSchedule(now);
    expect(
      new Date(`${schedule.startsAt}:00-06:00`).getTime() - now.getTime(),
    ).toBe(2 * 60 * 60 * 1000);
  }
  expect(demoSchedule(new Date("2027-01-01T05:30:00Z"))).toMatchObject({
    year: 2026,
  });
});
