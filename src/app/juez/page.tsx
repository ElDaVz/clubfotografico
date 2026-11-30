import { redirect } from "next/navigation";
// Legacy shared-session pages require explicit login instead of guessing a judge.
export default function JudgePage() {
  redirect("/ingresar");
}
