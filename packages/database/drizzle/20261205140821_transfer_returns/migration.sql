CREATE TYPE "return_status" AS ENUM('PENDING', 'CONFIRMED', 'DECLINED');--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD COLUMN "rejected_qty" numeric(14,3) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "return_status" "return_status";--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "return_decided_by" uuid;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "return_decided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "return_note" text;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_return_decided_by_users_id_fkey" FOREIGN KEY ("return_decided_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_rejected_within_qty" CHECK ("rejected_qty" >= 0 and "rejected_qty" <= "qty");