export type PublishedPhoto = {
  id: string;
  title: string;
  alt: string;
  width: number;
  height: number;
  /** Tiny embedded image; absent in older publications. */
  blur?: string;
  division: "Master" | "A" | "B" | "C";
  settings: { aperture: string; shutter: string; iso: number };
  mediaId: string;
  author: string;
  /** Null for months imported without roster members. */
  memberId: string | null;
  category: string;
  theme: string;
  place: number | null;
};
export type PublicationSnapshot = {
  title: string;
  seasonYear: number;
  jornada: number;
  date: string;
  winnerId: string | null;
  photos: PublishedPhoto[];
  coverIds: string[];
};
