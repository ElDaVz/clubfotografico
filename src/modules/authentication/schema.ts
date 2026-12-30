import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { members } from "../membership/schema";

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .unique()
      .references(() => members.id),
    username: text("username").unique().notNull(),
    // Visible name of accounts that do not belong to a roster member.
    name: text("name"),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["admin", "member"] }).notNull(),
    enabled: boolean("enabled").notNull().default(true),
    credentialVersion: integer("credential_version").notNull().default(1),
  },
  (t) => [
    check("accounts_role_check", sql`${t.role} IN ('admin', 'member')`),
    check(
      "accounts_member_check",
      sql`${t.role} <> 'member' OR ${t.memberId} IS NOT NULL`,
    ),
    check(
      "accounts_username_check",
      sql`${t.username} ~ '^[a-z0-9_.-]{3,32}$'`,
    ),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").references(() => members.id),
    accountId: uuid("account_id").references(() => accounts.id),
    purpose: text("purpose", {
      enum: ["activation", "recovery", "admin"],
    }).notNull(),
    invitedName: text("invited_name"),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    issuedBy: uuid("issued_by")
      .notNull()
      .references(() => accounts.id),
  },
  (t) => [
    check(
      "invitations_target_check",
      sql`(
  ${t.purpose} = 'activation' AND ${t.memberId} IS NOT NULL AND ${t.accountId} IS NULL
) OR (
  ${t.purpose} = 'recovery' AND ${t.accountId} IS NOT NULL AND ${t.memberId} IS NULL
) OR (
  ${t.purpose} = 'admin' AND ${t.invitedName} IS NOT NULL
  AND ${t.memberId} IS NULL AND ${t.accountId} IS NULL
)`,
    ),
  ],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
