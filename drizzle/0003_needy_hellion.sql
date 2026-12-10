CREATE TABLE "accounts" (
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"id_token" text,
	"session_state" text,
	"token_type" text,
	"scope" text,
	"expires_at" integer,
	"expires_in" integer,
	"created_at" timestamp with time zone,
	CONSTRAINT "accounts_provider_provider_account_id_key" PRIMARY KEY("provider","provider_account_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;