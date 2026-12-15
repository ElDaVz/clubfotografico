/** The panel becomes permanent as soon as the first division starts. */
export function canEditJudgePanel(event: {state: string; activeDivision: string | null; completed: readonly string[]}) {
  return event.state === "preparing" || (event.state === "active" && event.activeDivision === null && event.completed.length === 0);
}
