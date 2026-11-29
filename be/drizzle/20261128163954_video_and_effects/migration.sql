ALTER TABLE "moments" ADD COLUMN "media_type" text DEFAULT 'photo' NOT NULL;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "effects" jsonb;