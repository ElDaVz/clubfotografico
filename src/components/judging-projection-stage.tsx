"use client";

import type { ReactNode } from "react";
import type { JudgingView } from "../modules/judging/service";
import { JudgingProjectionScene } from "./judging-projection-scene";

export type ProjectionView = Pick<
  JudgingView,
  | "results"
  | "photo"
  | "division"
  | "theme"
  | "round"
  | "revealedTotal"
  | "confirmed"
  | "progress"
>;

export function JudgingProjectionStage({
  view,
  error = "",
  errorStatus = null,
  embedded = false,
  renderPhoto,
}: {
  view: ProjectionView | null;
  error?: string;
  errorStatus?: number | null;
  embedded?: boolean;
  renderPhoto: (
    photo: NonNullable<ProjectionView["photo"]>,
    thumbnail: boolean,
  ) => ReactNode;
}) {
  return (
    <JudgingProjectionScene
      view={view}
      error={error}
      errorStatus={errorStatus}
      embedded={embedded}
      renderPhoto={renderPhoto}
    />
  );
}
