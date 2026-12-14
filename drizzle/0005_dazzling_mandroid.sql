CREATE TYPE "public"."session_mode" AS ENUM('pomodoro', 'custom');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('running', 'interrupted', 'completed');--> statement-breakpoint
CREATE TABLE "focus_intervals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"mode" "session_mode" NOT NULL,
	"status" "session_status" DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"comment" text,
	"pomodoro_config" jsonb
);
--> statement-breakpoint
ALTER TABLE "focus_intervals" ADD CONSTRAINT "focus_intervals_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "focus_intervals_one_open_per_session" ON "focus_intervals" USING btree ("session_id") WHERE "focus_intervals"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX "focus_intervals_session_closed_idx" ON "focus_intervals" USING btree ("session_id","ended_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_one_open_per_user" ON "sessions" USING btree ("user_id") WHERE "sessions"."status" IN ('running', 'interrupted');--> statement-breakpoint
CREATE INDEX "sessions_activity_started_idx" ON "sessions" USING btree ("activity_id","started_at");