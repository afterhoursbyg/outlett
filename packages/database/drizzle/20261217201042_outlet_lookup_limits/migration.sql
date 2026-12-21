CREATE TABLE "outlet_lookup_limits" (
	"key" text PRIMARY KEY,
	"attempts" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "outlet_lookup_limits_expires_idx" ON "outlet_lookup_limits" ("expires_at");