import { ClubLogin } from "../../../components/judge-login";
import { eventReturnPath } from "../../../modules/authentication/return-path";
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const returnTo = eventReturnPath((await searchParams).returnTo);
  return (
    <section className="narrow">
      <h1>Ingresa al club</h1>
      <p className="muted">Selecciona cómo deseas ingresar.</p>
      <div className="panel">
        <ClubLogin returnTo={returnTo} />
      </div>
    </section>
  );
}
