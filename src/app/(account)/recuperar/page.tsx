import { InvitationForm } from "../../../components/invitation-form";
export default function RecoveryPage() {
  return (
    <section className="narrow">
      <h1>Recupera tu acceso</h1>
      <p className="muted">
        Usa la invitación que te compartió el administrador después de confirmar
        tu identidad.
      </p>
      <div className="panel">
        <InvitationForm purpose="recovery" />
      </div>
    </section>
  );
}
