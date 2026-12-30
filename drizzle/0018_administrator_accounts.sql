ALTER TABLE "accounts" ADD COLUMN "name" text;
--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "invited_name" text;
--> statement-breakpoint
ALTER TABLE "invitations" DROP CONSTRAINT "invitations_target_check";
--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_target_check" CHECK (
  (purpose = 'activation' AND member_id IS NOT NULL AND account_id IS NULL) OR
  (purpose = 'recovery' AND account_id IS NOT NULL AND member_id IS NULL) OR
  (purpose = 'admin' AND invited_name IS NOT NULL AND member_id IS NULL AND account_id IS NULL)
);
