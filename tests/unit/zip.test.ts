import { expect, it } from "vitest";
import { collect, readZip } from "../zip";
import {
  planZip,
  ZipLimitError,
  zipStream,
  type ZipSource,
} from "../../src/shared/zip";

function source(name: string, bytes: Buffer): ZipSource {
  return {
    name,
    bytes: bytes.length,
    open: async function* () {
      yield bytes;
    },
  };
}

it("streams store-only entries with data descriptors, CRCs and an exact length", async () => {
  const manifest = Buffer.from("Galería de prueba\r\n", "utf8");
  const photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const plan = planZip(
    [
      source("LEEME.txt", manifest),
      source("Master/1-primer-lugar.jpg", photo),
      source("A/niño-cometa-autor.jpg", photo),
    ],
    new Date("2026-12-15T18:30:00Z"),
  );
  const archive = await collect(zipStream(plan));
  expect(archive.length).toBe(plan.totalBytes);
  expect(archive.readUInt32LE(0)).toBe(0x04034b50);
  const entries = readZip(archive);
  expect([...entries.keys()]).toEqual([
    "LEEME.txt",
    "Master/1-primer-lugar.jpg",
    "A/niño-cometa-autor.jpg",
  ]);
  expect(entries.get("LEEME.txt")!.bytes).toEqual(manifest);
  expect(entries.get("Master/1-primer-lugar.jpg")!.bytes).toEqual(photo);
  expect(entries.get("LEEME.txt")!.flags & 0x0008).toBe(0x0008);
  expect(entries.get("A/niño-cometa-autor.jpg")!.flags & 0x0800).toBe(0x0800);
});

it("writes the standard CRC-32 vector", async () => {
  const plan = planZip(
    [source("LEEME.txt", Buffer.from("123456789"))],
    new Date("2026-12-15T18:30:00Z"),
  );
  const archive = await collect(zipStream(plan));
  const central = archive.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  expect(archive.readUInt32LE(central + 16)).toBe(0xcbf43926);
});

it("rejects duplicate, traversal and absolute names", () => {
  const date = new Date("2026-12-15T18:30:00Z");
  const bytes = Buffer.from("x");
  for (const names of [
    ["a.jpg", "a.jpg"],
    ["../a.jpg"],
    ["/a.jpg"],
    ["Master//a.jpg"],
    ["Master/../a.jpg"],
    ["Master\\a.jpg"],
  ])
    expect(() =>
      planZip(
        names.map((name) => source(name, bytes)),
        date,
      ),
    ).toThrow();
});

it("rejects packages and entries beyond the classic ZIP limit", () => {
  const date = new Date("2026-12-15T18:30:00Z");
  expect(() =>
    planZip([source("grande.jpg", Buffer.alloc(1))], date),
  ).not.toThrow();
  const fake = (name: string, bytes: number): ZipSource => ({
    name,
    bytes,
    open: async function* () {},
  });
  expect(() => planZip([fake("uno.jpg", 0xff_ff_ff_ff)], date)).toThrow(
    ZipLimitError,
  );
  expect(() =>
    planZip(
      [fake("uno.jpg", 2_200_000_000), fake("dos.jpg", 2_200_000_000)],
      date,
    ),
  ).toThrow(ZipLimitError);
  expect(() =>
    planZip(
      Array.from({ length: 65_536 }, (_, index) => fake(`${index}.jpg`, 1)),
      date,
    ),
  ).toThrow(ZipLimitError);
});

it("fails when a source no longer matches its planned size", async () => {
  const plan = planZip(
    [
      {
        name: "a.jpg",
        bytes: 4,
        open: async function* () {
          yield Buffer.from([1, 2]);
        },
      },
    ],
    new Date("2026-12-15T18:30:00Z"),
  );
  await expect(collect(zipStream(plan))).rejects.toThrow("cambió de tamaño");
});
