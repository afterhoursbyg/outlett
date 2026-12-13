CREATE TYPE "payment_method" AS ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER');--> statement-breakpoint
ALTER TABLE "salary_payments" ADD COLUMN "payment_method" "payment_method";