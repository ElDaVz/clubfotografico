import { requireAdmin } from "../../../../modules/authentication/session";
import { listMembers } from "../../../../modules/membership/service";
import { Roster } from "../../../../components/roster";

export const dynamic = "force-dynamic";
export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialFilters = {
    search: typeof params.search === "string" ? params.search : "",
    division: ["Master", "A", "B", "C"].includes(String(params.division))
      ? String(params.division)
      : "",
    status: ["active", "inactive"].includes(String(params.status))
      ? String(params.status)
      : "",
    activation: ["activated", "pending"].includes(String(params.activation))
      ? String(params.activation)
      : "",
  };
  const actor = await requireAdmin();
  return (
    <>
      <Roster
        members={await listMembers(actor)}
        initialFilters={initialFilters}
      />
    </>
  );
}
