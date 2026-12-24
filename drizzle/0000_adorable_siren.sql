CREATE TYPE "public"."book_format" AS ENUM('kindle', 'audible', 'hardcover', 'paperback', 'mass_market_paperback', 'other');--> statement-breakpoint
CREATE TYPE "public"."contributor_role" AS ENUM('author', 'narrator');--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"key_prefix" text NOT NULL,
	"key_hash" text NOT NULL,
	"monthly_limit" integer NOT NULL,
	"rate_limit_per_minute" integer NOT NULL,
	"requests_used" integer DEFAULT 0 NOT NULL,
	"period_start" timestamp with time zone DEFAULT now() NOT NULL,
	"rate_window_start" timestamp with time zone,
	"rate_window_count" integer DEFAULT 0 NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_keys_key_hash_unique" UNIQUE("key_hash"),
	CONSTRAINT "api_keys_monthly_limit_check" CHECK ("api_keys"."monthly_limit" > 0),
	CONSTRAINT "api_keys_rate_limit_check" CHECK ("api_keys"."rate_limit_per_minute" > 0),
	CONSTRAINT "api_keys_requests_used_check" CHECK ("api_keys"."requests_used" >= 0),
	CONSTRAINT "api_keys_rate_window_count_check" CHECK ("api_keys"."rate_window_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "edition_contributors" (
	"edition_asin" text NOT NULL,
	"person_id" uuid NOT NULL,
	"role" "contributor_role" NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "edition_contributors_edition_asin_person_id_role_pk" PRIMARY KEY("edition_asin","person_id","role"),
	CONSTRAINT "edition_contributors_position_check" CHECK ("edition_contributors"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "editions" (
	"asin" text PRIMARY KEY NOT NULL,
	"work_id" uuid NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"format" "book_format" NOT NULL,
	"description" text,
	"cover_url" text,
	"purchase_url" text NOT NULL,
	"source" text NOT NULL,
	"source_url" text NOT NULL,
	"publisher" text,
	"published_at" date,
	"language" text,
	"page_count" integer,
	"duration_seconds" integer,
	"file_size" text,
	"weight_value" double precision,
	"weight_unit" text,
	"dimensions_length" double precision,
	"dimensions_width" double precision,
	"dimensions_height" double precision,
	"dimensions_unit" text,
	"isbn10" text,
	"isbn13" text,
	"series_id" uuid,
	"series_position" double precision,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "editions_page_count_check" CHECK ("editions"."page_count" is null or "editions"."page_count" > 0),
	CONSTRAINT "editions_duration_seconds_check" CHECK ("editions"."duration_seconds" is null or "editions"."duration_seconds" > 0),
	CONSTRAINT "editions_series_position_check" CHECK ("editions"."series_position" is null or "editions"."series_position" > 0)
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "people_normalized_name_unique" UNIQUE("normalized_name")
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "series_normalized_name_unique" UNIQUE("normalized_name")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "works" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_key" text NOT NULL,
	"parent_asin" text,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "works_source_key_unique" UNIQUE("source_key")
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edition_contributors" ADD CONSTRAINT "edition_contributors_edition_asin_editions_asin_fk" FOREIGN KEY ("edition_asin") REFERENCES "public"."editions"("asin") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edition_contributors" ADD CONSTRAINT "edition_contributors_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editions" ADD CONSTRAINT "editions_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "public"."works"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editions" ADD CONSTRAINT "editions_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_keys_user_id_idx" ON "api_keys" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "edition_contributors_person_id_idx" ON "edition_contributors" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "editions_work_id_idx" ON "editions" USING btree ("work_id");--> statement-breakpoint
CREATE INDEX "editions_series_id_idx" ON "editions" USING btree ("series_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "works_parent_asin_idx" ON "works" USING btree ("parent_asin");