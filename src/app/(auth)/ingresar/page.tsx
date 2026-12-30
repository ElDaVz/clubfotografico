import { ClubLogin } from "../../../components/judge-login";
import {
  loginNotice,
  loginReturnPath,
} from "../../../modules/authentication/return-path";
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const requested = (await searchParams).returnTo;
  const notice = loginNotice(requested);
  return (
    <section className="narrow">
      <h1>Ingresa al club</h1>
      <p className="muted">Selecciona cómo deseas ingresar.</p>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <div className="panel">
        <ClubLogin returnTo={loginReturnPath(requested)} />
      </div>
    </section>
  );
}
