import { InvitationForm } from "../../../../components/invitation-form";
export default function AdministratorActivationPage() {
  return (
    <section className="narrow">
      <h1>Activa tu cuenta de administrador</h1>
      <p className="muted">
        Elige un usuario distinto al de tu cuenta de socio, si tienes una.
      </p>
      <div className="panel">
        <InvitationForm purpose="admin" />
      </div>
    </section>
  );
}
