import type { listMembers } from "./service";

type Member = Awaited<ReturnType<typeof listMembers>>[number];
export type MemberFilters = {
  search: string;
  division: string;
  status: string;
  activation: string;
};
export function filterMembers(members: Member[], filters: MemberFilters) {
  const search = filters.search.trim().toLocaleLowerCase("es");
  return members.filter(
    (member) =>
      (!search ||
        [member.name, member.username ?? ""].some((value) =>
          value.toLocaleLowerCase("es").includes(search),
        )) &&
      (!filters.division || member.division === filters.division) &&
      (!filters.status || member.active === (filters.status === "active")) &&
      (!filters.activation ||
        Boolean(member.activated) === (filters.activation === "activated")),
  );
}
export function membershipSummary(members: Member[]) {
  return {
    total: members.length,
    active: members.filter((member) => member.active).length,
    inactive: members.filter((member) => !member.active).length,
    pending: members.filter((member) => member.active && !member.activated)
      .length,
  };
}
