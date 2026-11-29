import { LoginForm } from "../../../components/login-form";
export default function LoginPage() {
  return (
    <section className="narrow">
      <h1>Ingresa al club</h1>
      <p className="muted">Usa el usuario que elegiste al activar tu cuenta.</p>
      <div className="panel">
        <LoginForm />
      </div>
    </section>
  );
}
