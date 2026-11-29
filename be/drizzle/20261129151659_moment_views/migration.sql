CREATE TABLE "moment_views" (
	"moment_id" uuid,
	"user_id" uuid,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moment_views_pkey" PRIMARY KEY("moment_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "moment_views" ADD CONSTRAINT "moment_views_moment_id_moments_id_fkey" FOREIGN KEY ("moment_id") REFERENCES "moments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "moment_views" ADD CONSTRAINT "moment_views_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;