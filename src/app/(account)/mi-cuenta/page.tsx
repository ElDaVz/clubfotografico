import Link from "next/link";
import styles from "../../../components/club-look.module.css";
import { ActionIcon } from "../../../components/action-icon";
import { InitialsAvatar } from "../../../components/initials-avatar";
import { Logout } from "../../../components/logout";
import { requireSession } from "../../../modules/authentication/session";
import { listOwnEntries } from "../../../modules/competitions/submissions";
import { readMemberPoints } from "../../../modules/standings/service";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const { claims, actor } = await requireSession("/mi-cuenta");
  const member = actor.role === "member";
  const [ownEntries, points] = member
    ? await Promise.all([listOwnEntries(claims), readMemberPoints(claims)])
    : [null, null];
  const photos =
    ownEntries?.filter((entry) => entry.status === "ready").length ?? null;
  const stats = [
    {
      icon: "users" as const,
      label: "División",
      value: member ? (actor.division ?? "—") : "—",
    },
    {
      icon: "userCheck" as const,
      label: "Membresía",
      value: member ? "Activa" : "Administrador",
    },
    {
      icon: "camera" as const,
      label: "Fotos subidas",
      value: photos === null ? "—" : String(photos),
    },
    {
      icon: "trophy" as const,
      label: "Puntos en liga",
      value: points === null ? "—" : String(points.total),
    },
  ];
  return (
    <section>
      <div className={styles.hero}>
        <InitialsAvatar
          name={actor.name}
          division={actor.division ?? undefined}
        />
        <div>
          <h1 className={styles.big}>
            Hola, <span>{actor.name}</span>
          </h1>
          <p className={styles.lead}>
            Tu espacio en el Club Fotográfico Quetzaltenango.
          </p>
        </div>
      </div>
      <div className={`${styles.grid} ${styles.g4} ${styles.kpis}`}>
        {stats.map((stat) => (
          <div className={`${styles.card} ${styles.kpi}`} key={stat.label}>
            <div className={styles.tile}>
              <ActionIcon name={stat.icon} />
            </div>
            <div>
              <b>{stat.value}</b>
              <span>{stat.label}</span>
            </div>
          </div>
        ))}
      </div>
      <div className={styles.card}>
        <h2>Mi cuenta</h2>
        <div className={styles.pend}>
          <ActionIcon name="users" />
          <div>
            Usuario · <b>{actor.username}</b>
          </div>
        </div>
        <div className={styles.pend}>
          <ActionIcon name="sliders" />
          <div>
            División ·{" "}
            <span className={`${styles.badge} ${styles.badgeOr}`}>
              {actor.division ?? "—"}
            </span>
          </div>
        </div>
        <div className={styles.pend}>
          <ActionIcon name="check" />
          <div>
            Membresía{" "}
            <span className={`${styles.badge} ${styles.badgeGr}`}>
              {member ? "Activa" : "Administrador"}
            </span>
          </div>
        </div>
      </div>
      <div className={styles.actions}>
        {member ? (
          <Link href="/tablas" className={`${styles.btn} ${styles.btnQuiet}`}>
            <ActionIcon name="trophy" />
            Consultar mi liga
          </Link>
        ) : (
          <div className={styles.adminLinks}>
            <Link href="/admin" className={styles.btn}>
              Resumen general
            </Link>
            <Link href="/admin/socios" className={styles.btn}>
              Administrar socios
            </Link>
            <Link href="/admin/eventos" className={styles.btn}>
              Administrar competencias
            </Link>
          </div>
        )}
        <Logout />
      </div>
    </section>
  );
}
