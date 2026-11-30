import { JudgingProjection } from "../../../components/judging-projection";
export default async function ProjectionPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  return <JudgingProjection eventId={(await params).eventId} />;
}
