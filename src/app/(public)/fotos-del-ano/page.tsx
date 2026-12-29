import type { Metadata } from "next";
import { AnnualGallery } from "./annual-gallery";
import {
  annualCategories,
  type AnnualCategory,
} from "../../../shared/annual-gallery";
import { publishedAnnualGallery } from "../../../modules/publishing/annual";

export const metadata: Metadata = { title: "Fotos del año" };
export const dynamic = "force-dynamic";
export default async function AnnualPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const category: AnnualCategory = annualCategories.includes(
    query.categoria as AnnualCategory,
  )
    ? (query.categoria as AnnualCategory)
    : "color";
  return (
    <AnnualGallery
      category={category}
      collections={await publishedAnnualGallery()}
    />
  );
}
