import photos from "../../fixtures/gallery/photos.json";
import type { GalleryPhotoData } from "../components/gallery-photo";

export function demoGalleryEnabled() {
  return (
    process.env.NODE_ENV === "development" ||
    process.env.CLUB_DEMO_FIXTURES === "true"
  );
}

export function demoGallery(): GalleryPhotoData[] {
  if (!demoGalleryEnabled()) return [];
  return photos.map(({ aperture, shutter, iso, ...photo }) => ({
    ...photo,
    demonstration: true,
    src: `/api/demo/gallery/${photo.id}`,
    settings: { aperture, shutter, iso },
  }));
}

export function demoPhotoFile(id: string) {
  return demoGalleryEnabled() && photos.some((photo) => photo.id === id)
    ? `${id}.jpg`
    : null;
}
