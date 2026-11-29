ALTER TABLE "friendships" ADD COLUMN "requester_shares_from" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "friendships" ADD COLUMN "addressee_shares_from" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "friendships" ADD COLUMN "accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "audience" text DEFAULT 'all' NOT NULL;--> statement-breakpoint
UPDATE "friendships" SET "accepted_at" = "created_at" WHERE "status" = 'accepted';
