ALTER TABLE "messages" ADD COLUMN "audio_url" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "waveform" jsonb;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "waveform" jsonb;