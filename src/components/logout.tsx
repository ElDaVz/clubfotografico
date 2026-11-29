"use client";
import { signOut } from "next-auth/react";

export function Logout() {
  return (
    <button
      type="button"
      className="secondary"
      onClick={() => void signOut({ callbackUrl: "/ingresar" })}
    >
      Cerrar sesión
    </button>
  );
}
