CREATE TABLE "hits" (
	"hit_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "hits_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"link_id" bigint NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "hits_source_check" CHECK ("hits"."source" in ('link', 'qr'))
);
--> statement-breakpoint
CREATE TABLE "links" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disabled" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "links_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"notes" text,
	"owner_email" text,
	"owner_name" text,
	"owner_sub" text NOT NULL,
	"target_url" text NOT NULL,
	"title" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"url_slug" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hits" ADD CONSTRAINT "hits_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hits_link_id_hit_at_idx" ON "hits" USING btree ("link_id","hit_at");--> statement-breakpoint
CREATE UNIQUE INDEX "links_url_slug_key" ON "links" USING btree ("url_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "links_url_slug_lower_key" ON "links" USING btree (lower("url_slug"));--> statement-breakpoint
CREATE INDEX "links_owner_sub_idx" ON "links" USING btree ("owner_sub");--> statement-breakpoint
CREATE INDEX "links_created_at_idx" ON "links" USING btree ("created_at");