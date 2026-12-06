CREATE TABLE "email_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"email" text NOT NULL,
	"purpose" text NOT NULL,
	"token_hash" text NOT NULL,
	"signup" jsonb,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "email_links_email_purpose_idx" ON "email_links" ("email","purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "email_links_token_idx" ON "email_links" ("token_hash");--> statement-breakpoint
-- Supabase serves the public schema over its REST API to anyone holding the project's
-- anon key. PicCap only reaches the database through its own API (as the table owner,
-- which RLS doesn't restrict), so turning RLS on with no policies closes that door.
ALTER TABLE "email_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_identities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "friendships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "groups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "group_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "moments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "moment_groups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "moment_recipients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "moment_views" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "message_reactions" ENABLE ROW LEVEL SECURITY;
