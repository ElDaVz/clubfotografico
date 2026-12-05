import { afterEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import photos from "../../fixtures/gallery/photos.json";
import { demoGallery, demoPhotoFile } from "../../src/shared/demo-gallery";
import { GET } from "../../src/app/api/demo/gallery/[id]/route";

afterEach(() => vi.unstubAllEnvs());

it("serves the supplied collection only in development and rejects unknown asset paths", async () => {
  vi.stubEnv("CLUB_DEMO_FIXTURES", "false");
  vi.stubEnv("NODE_ENV", "development");
  expect(demoGallery()).toHaveLength(13);
  expect(new Set(demoGallery().map((photo) => photo.id)).size).toBe(13);
  expect(demoPhotoFile("../environment")).toBeNull();
  expect(demoPhotoFile("club-99")).toBeNull();
  const response = await GET(
    new Request("http://localhost/api/demo/gallery/club-01"),
    { params: Promise.resolve({ id: "club-01" }) },
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("image/jpeg");
  for (const mode of ["production", "test"]) {
    vi.stubEnv("NODE_ENV", mode);
    expect(demoGallery()).toEqual([]);
    expect(demoPhotoFile("club-01")).toBeNull();
    expect(
      (
        await GET(new Request("http://localhost/api/demo/gallery/club-01"), {
          params: Promise.resolve({ id: "club-01" }),
        })
      ).status,
    ).toBe(404);
  }
});

it("keeps real dimensions for all club photographs and has both portrait and landscape inputs", async () => {
  const orientations = new Set<string>();
  for (const photo of photos) {
    const metadata = await sharp(`fixtures/gallery/${photo.id}.jpg`).metadata();
    expect([metadata.width, metadata.height]).toEqual([
      photo.width,
      photo.height,
    ]);
    expect(metadata.format).toBe("jpeg");
    expect(metadata.exif).toBeUndefined();
    orientations.add(photo.width > photo.height ? "landscape" : "portrait");
  }
  expect([...orientations].sort()).toEqual(["landscape", "portrait"]);
});

it("serves the same mocks in the stable demo build only when explicitly enabled on the server", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CLUB_DEMO_FIXTURES", "true");
  expect(demoGallery()).toHaveLength(13);
  expect(
    (
      await GET(
        new Request("https://demo.example.com/api/demo/gallery/club-01"),
        { params: Promise.resolve({ id: "club-01" }) },
      )
    ).status,
  ).toBe(200);
  expect(demoPhotoFile("../../.env")).toBeNull();
  vi.stubEnv("CLUB_DEMO_FIXTURES", "false");
  expect(demoGallery()).toEqual([]);
  expect(demoPhotoFile("club-01")).toBeNull();
});
