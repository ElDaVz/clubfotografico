import { LoginForm } from "../../../components/login-form";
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
      <p className="muted">Usa el usuario que elegiste al activar tu cuenta.</p>
      <div className="panel">
        <LoginForm returnTo={returnTo} />
      </div>
    </section>
  );
}
