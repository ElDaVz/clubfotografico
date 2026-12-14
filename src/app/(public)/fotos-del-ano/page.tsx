import type { Metadata } from "next";
import { AnnualGallery } from "./annual-gallery";
import {
  annualCategories,
  annualGallery,
  type AnnualCategory,
} from "../../../shared/annual-gallery";
import { demoGalleryEnabled } from "../../../shared/demo-gallery";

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
  const demonstration = demoGalleryEnabled();
  const populated = demonstration && query.muestra === "1";
  return (
    <AnnualGallery
      key={`${category}:${populated}`}
      category={category}
      collections={annualGallery(populated)}
      demonstration={demonstration}
      populated={populated}
    />
  );
}
