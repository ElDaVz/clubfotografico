import { describe, expect, it } from "vitest";
import { canEditJudgePanel } from "../../src/modules/judging/panel-policy";

const active = {
  state: "active",
  activeDivision: null as string | null,
  completed: [] as string[],
};

describe("judge panel policy", () => {
  it("allows changes while preparing and after starting before the first division", () => {
    expect(canEditJudgePanel({ ...active, state: "preparing" })).toBe(true);
    expect(canEditJudgePanel(active)).toBe(true);
  });

  it("fixes the panel once a division starts or has completed", () => {
    expect(canEditJudgePanel({ ...active, activeDivision: "C" })).toBe(false);
    expect(canEditJudgePanel({ ...active, completed: ["C"] })).toBe(false);
  });

  it("keeps the panel fixed after Foto del mes or finalization", () => {
    expect(
      canEditJudgePanel({
        ...active,
        completed: ["Master", "A", "B", "C"],
      }),
    ).toBe(false);
    expect(canEditJudgePanel({ ...active, state: "finished" })).toBe(false);
  });
});
