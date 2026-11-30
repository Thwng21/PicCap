CREATE TABLE "moment_groups" (
	"moment_id" uuid,
	"group_id" uuid,
	CONSTRAINT "moment_groups_pkey" PRIMARY KEY("moment_id","group_id")
);
--> statement-breakpoint
CREATE INDEX "moment_groups_group_idx" ON "moment_groups" ("group_id");--> statement-breakpoint
ALTER TABLE "moment_groups" ADD CONSTRAINT "moment_groups_moment_id_moments_id_fkey" FOREIGN KEY ("moment_id") REFERENCES "moments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "moment_groups" ADD CONSTRAINT "moment_groups_group_id_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE;--> statement-breakpoint
-- Moments already posted into a group keep it.
INSERT INTO "moment_groups" ("moment_id", "group_id")
SELECT "id", "group_id" FROM "moments" WHERE "group_id" IS NOT NULL
ON CONFLICT DO NOTHING;
