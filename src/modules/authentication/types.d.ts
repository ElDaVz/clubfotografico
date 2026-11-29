import type { Claims } from "./service";

declare module "next-auth" {
  interface Session {
    claims?: Claims;
  }
  interface User {
    credentialVersion: number;
  }
}
