import { Administrators } from "../../../../components/administrators";
import { listAdministrators } from "../../../../modules/authentication/administrators";
import { requireAdmin } from "../../../../modules/authentication/session";

export const dynamic = "force-dynamic";
export default async function AdministratorsPage() {
  const actor = await requireAdmin();
  return (
    <Administrators currentId={actor.id} {...await listAdministrators(actor)} />
  );
}
