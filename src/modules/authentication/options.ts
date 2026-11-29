import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authenticate } from "./service";
import { SESSION_SECONDS } from "./credentials";

export function authOptions(): NextAuthOptions {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("NEXTAUTH_SECRET must contain at least 32 characters");
  return {
    secret,
    session: { strategy: "jwt", maxAge: SESSION_SECONDS },
    jwt: { maxAge: SESSION_SECONDS },
    pages: { signIn: "/ingresar", error: "/ingresar" },
    providers: [
      Credentials({
        name: "Usuario y contraseña",
        credentials: {
          username: { label: "Usuario", type: "text" },
          password: { label: "Contraseña", type: "password" },
        },
        async authorize(credentials, request) {
          const source =
            process.env.TRUST_PROXY === "true"
              ? String(request.headers?.["x-forwarded-for"] ?? "direct")
                  .split(",")[0]
                  .trim()
                  .slice(0, 100)
              : "direct";
          try {
            const actor = await authenticate(
              credentials?.username,
              credentials?.password,
              source,
            );
            return actor
              ? {
                  id: actor.id,
                  name: actor.name,
                  credentialVersion: actor.version,
                }
              : null;
          } catch {
            // No database, password, token, or account-existence details in auth errors.
            throw new Error(
              "No fue posible ingresar. Verifica tus datos o intenta más tarde.",
            );
          }
        },
      }),
    ],
    callbacks: {
      async jwt({ token, user }) {
        if (user) {
          token.accountId = user.id;
          token.version = user.credentialVersion;
          token.startedAt = Date.now();
        }
        return token;
      },
      async session({ session, token }) {
        if (
          typeof token.accountId === "string" &&
          typeof token.version === "number" &&
          typeof token.startedAt === "number"
        ) {
          session.claims = {
            id: token.accountId,
            version: token.version,
            issuedAt: token.startedAt,
          };
        }
        return session;
      },
    },
  };
}
