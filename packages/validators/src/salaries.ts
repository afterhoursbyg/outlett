import { z } from "zod";

const money = z.string().trim().regex(/^\d{1,11}(\.\d{1,2})?$/, "Enter an amount with up to 2 decimals");

export const monthSchema = z.string().regex(/^(?!0000-)\d{4}-(0[1-9]|1[0-2])$/, "Choose a month");

export const monthlySalarySchema = z.object({ monthlySalary: money });

export const paymentMethods = ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"] as const;
export const paymentMethodLabels: Record<(typeof paymentMethods)[number], string> = { CASH: "Cash", UPI: "UPI", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque", OTHER: "Other" };

export const settleSalarySchema = z.object({
  paymentMethod: z.enum(paymentMethods, "Choose how it was paid"),
  month: monthSchema,
  settledAmount: money,
  paidOn: z.iso.date(),
  reason: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(500).optional()),
});
export type SettleSalaryInput = z.infer<typeof settleSalarySchema>;

const optionalText = (max: number) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(max).optional());

export const advanceSchema = z.object({
  month: monthSchema,
  amount: money.refine((v) => Number(v) > 0, "Enter an amount greater than zero"),
  paymentMethod: z.enum(paymentMethods, "Choose how it was paid"),
  paidOn: z.iso.date(),
  note: optionalText(300),
});
export type AdvanceInput = z.infer<typeof advanceSchema>;

/** Editing an advance keeps its month; only the money details change. */
export const advanceEditSchema = advanceSchema.omit({ month: true });
export type AdvanceEditInput = z.infer<typeof advanceEditSchema>;
