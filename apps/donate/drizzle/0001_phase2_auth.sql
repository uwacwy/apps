CREATE TABLE "admin_invites" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"email" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invited_by" text NOT NULL,
	"org_id" uuid,
	"role" "admin_role" NOT NULL,
	CONSTRAINT "admin_invites_email_role_org_key" UNIQUE NULLS NOT DISTINCT("email","role","org_id")
);
--> statement-breakpoint
CREATE TABLE "org_identity_providers" (
	"connector_id" text NOT NULL,
	"display_name" text NOT NULL,
	"last_test" jsonb,
	"org_id" uuid PRIMARY KEY NOT NULL,
	"settings" jsonb NOT NULL,
	"type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "org_content" ADD COLUMN "sign_in_label" text;--> statement-breakpoint
ALTER TABLE "admin_invites" ADD CONSTRAINT "admin_invites_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_identity_providers" ADD CONSTRAINT "org_identity_providers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "org_identity_providers_connector_key" ON "org_identity_providers" USING btree ("connector_id");--> statement-breakpoint
ALTER TABLE "admin_memberships" ADD CONSTRAINT "admin_memberships_user_role_org_key" UNIQUE NULLS NOT DISTINCT("user_id","role","org_id");