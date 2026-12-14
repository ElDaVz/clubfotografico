export function overviewMetrics(
  members: { active: boolean; activated: unknown }[],
  events: { judgingState: string | null }[],
) {
  const total = members.length;
  const active = members.filter((member) => member.active).length;
  const activated = members.filter((member) =>
    Boolean(member.activated),
  ).length;
  const finished = events.filter(
    (event) => event.judgingState === "finished",
  ).length;
  const metrics = [
    {
      label: "Socios registrados",
      value: total,
      measure: "Cuentas activadas",
      count: activated,
      total,
      icon: "users",
    },
    {
      label: "Membresías activas",
      value: active,
      measure: "Activas en el padrón",
      count: active,
      total,
      icon: "userCheck",
    },
    {
      label: "Membresías inactivas",
      value: total - active,
      measure: "Inactivas en el padrón",
      count: total - active,
      total,
      icon: "userMinus",
    },
    {
      label: "Eventos registrados",
      value: events.length,
      measure: "Eventos finalizados",
      count: finished,
      total: events.length,
      icon: "calendar",
    },
  ] as const;
  return metrics.map((metric) => ({
    ...metric,
    percent: metric.total ? (metric.count / metric.total) * 100 : 0,
  }));
}
