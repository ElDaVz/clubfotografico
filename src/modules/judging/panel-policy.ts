/** The panel can change while preparing and until the first division starts. */
export function canEditJudgePanel(event: {
  state: string;
  activeDivision: string | null;
  completed: readonly string[];
}) {
  return (
    event.state === "preparing" ||
    (event.state === "active" &&
      event.activeDivision === null &&
      event.completed.length === 0)
  );
}
