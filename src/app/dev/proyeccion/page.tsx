import { notFound } from "next/navigation";
import { ProjectionPreview } from "./projection-preview";

export const dynamic = "force-dynamic";

export default function ProjectionPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ProjectionPreview />;
}
