CREATE TYPE division AS ENUM ('Master', 'A', 'B', 'C');
--> statement-breakpoint
CREATE TABLE members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  name_key text NOT NULL,
  division division NOT NULL DEFAULT 'C',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX members_name_key_idx ON members (name_key);
--> statement-breakpoint
CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid UNIQUE REFERENCES members(id),
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  credential_version integer NOT NULL DEFAULT 1,
  CONSTRAINT accounts_role_check CHECK (role IN ('admin', 'member')),
  CONSTRAINT accounts_member_check CHECK (role <> 'member' OR member_id IS NOT NULL),
  CONSTRAINT accounts_username_check CHECK (username ~ '^[a-z0-9_.-]{3,32}$')
);
--> statement-breakpoint
CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid REFERENCES members(id),
  account_id uuid REFERENCES accounts(id),
  purpose text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  revoked_at timestamptz,
  issued_by uuid NOT NULL REFERENCES accounts(id),
  CONSTRAINT invitations_target_check CHECK (
    (purpose = 'activation' AND member_id IS NOT NULL AND account_id IS NULL) OR
    (purpose = 'recovery' AND account_id IS NOT NULL AND member_id IS NULL)
  )
);
--> statement-breakpoint
CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  target_id uuid NOT NULL,
  metadata jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE FUNCTION reject_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit records are append-only';
END;
$$;
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit
FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
