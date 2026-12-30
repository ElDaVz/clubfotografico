import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { decodePhoto } from "../../src/modules/media/processing";
import { photoDetails, uploadSize } from "../../src/modules/media/rules";
import {
  loginNotice,
  loginReturnPath,
} from "../../src/modules/authentication/return-path";

describe("MED-08 full JPEG validation and private previews", () => {
  it("preserves composition, applies orientation and strips identifying metadata", async () => {
    const bytes = await sharp({
      create: { width: 40, height: 80, channels: 3, background: "red" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const result = await decodePhoto(bytes);
    expect(result).toMatchObject({ width: 80, height: 40 });
    const preview = await sharp(result.preview).metadata();
    expect(preview).toMatchObject({ width: 80, height: 40, space: "srgb" });
    expect(preview.exif).toBeUndefined();
    expect(preview.orientation).toBeUndefined();
    const judging = await sharp(result.judging).metadata();
    expect(judging).toMatchObject({ width: 80, height: 40, space: "srgb" });
    expect(judging.exif).toBeUndefined();
    expect(judging.xmp).toBeUndefined();
    expect(judging.iptc).toBeUndefined();
    expect(judging.orientation).toBeUndefined();
  });
  it("MED-12 preserves judging resolution while bounding the separate upload preview", async () => {
    const bytes = await sharp({
      create: { width: 2600, height: 80, channels: 3, background: "blue" },
    })
      .jpeg()
      .toBuffer();
    const result = await decodePhoto(bytes);
    expect(await sharp(result.preview).metadata()).toMatchObject({
      width: 2048,
    });
    expect(await sharp(result.light).metadata()).toMatchObject({ width: 1200 });
    expect(await sharp(result.judging).metadata()).toMatchObject({
      width: 2600,
      height: 80,
    });
  });
  it("rejects a disguised PNG and a truncated JPEG rather than trusting headers", async () => {
    const png = await sharp({
      create: { width: 100, height: 100, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    await expect(decodePhoto(png)).rejects.toThrow("JPEG inválido");
    const jpeg = await sharp(png).jpeg().toBuffer();
    await expect(
      decodePhoto(jpeg.subarray(0, jpeg.length - 30)),
    ).rejects.toThrow("JPEG inválido");
  });
  it("rejects JPEG headers over 100 megapixels before allocating their pixels", async () => {
    const jpeg = await sharp({
      create: { width: 10, height: 10, channels: 3, background: "blue" },
    })
      .jpeg()
      .toBuffer();
    const marker = jpeg.indexOf(Buffer.from([0xff, 0xc0]));
    expect(marker).toBeGreaterThan(0);
    jpeg.writeUInt16BE(12000, marker + 5);
    jpeg.writeUInt16BE(12000, marker + 7);
    await expect(decodePhoto(jpeg)).rejects.toThrow("JPEG inválido");
  });
  it("enforces byte bounds and bounded manual details", () => {
    expect(uploadSize(35_000_000)).toBe(35_000_000);
    for (const value of [0, -1, 35_000_001, NaN, 1.5])
      expect(() => uploadSize(value)).toThrow();
    expect(
      photoDetails({
        title: "  Retrato  ",
        technical: { iso: " 100 ", lens: "" },
      }),
    ).toEqual({ title: "Retrato", technical: { iso: "100" } });
    expect(() => photoDetails({ title: " " })).toThrow();
    expect(() =>
      photoDetails({
        title: "Retrato",
        technical: { camera: "x".repeat(101) },
      }),
    ).toThrow();
  });
  it("allows only known member destinations after login and explains them", () => {
    for (const [destination, notice] of [
      ["/eventos/12345678-1234-1234-1234-123456789abc", /este evento/],
      ["/eventos", /los eventos/],
      ["/tablas", /la liga/],
      ["/mi-cuenta", /tu cuenta/],
    ] as const) {
      expect(loginReturnPath(destination)).toBe(destination);
      expect(loginNotice(destination)).toMatch(notice);
    }
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "/eventos/../admin",
      "/admin",
      "toString",
      ["/eventos"],
      undefined,
    ]) {
      expect(loginReturnPath(value)).toBe("/mi-cuenta");
      expect(loginNotice(value)).toBeNull();
    }
  });
});
