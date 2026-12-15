import { InvitationForm } from "../../../components/invitation-form";
export default function ActivationPage() {
  return (
    <section className="narrow">
      <h1>Activa tu cuenta</h1>
      <p className="muted">Elige tus datos para ingresar al área de socios.</p>
      <div className="panel">
        <InvitationForm purpose="activation" />
      </div>
    </section>
  );
}
