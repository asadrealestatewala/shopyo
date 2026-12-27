CREATE TABLE "plan_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" text,
	"shop_name" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"reference" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "platform_plan" (
	"id" text PRIMARY KEY NOT NULL,
	"enabled_at" timestamp with time zone,
	"accounts" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_plans" (
	"shop_id" text PRIMARY KEY NOT NULL,
	"until" timestamp with time zone,
	"free" boolean DEFAULT false NOT NULL,
	"notice" text
);
--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "plan_ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "plan_payments" ADD CONSTRAINT "plan_payments_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_plans" ADD CONSTRAINT "shop_plans_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_payments_shop_idx" ON "plan_payments" USING btree ("shop_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_payments_waiting_idx" ON "plan_payments" USING btree ("shop_id") WHERE status = 'waiting';