import { z } from "zod";

/** Rupee amount with up to 2 decimals; blank counts as 0. Kept as a string so it never becomes a float. */
const amount = (label: string) =>
  z.preprocess(
    (v) => (v === "" || v == null ? "0" : typeof v === "string" ? v.replace(/,/g, "").trim() : v),
    z.string().regex(/^\d{1,11}(\.\d{1,2})?$/, `${label}: enter an amount in rupees, up to 2 decimals`),
  );

export const paymentFields = ["cash", "upi", "card", "other"] as const;
export const paymentLabels = { cash: "Cash", upi: "UPI", card: "Card", other: "Other" } as const;

/** A sub-outlet's sale for one day. */
export const saleSchema = z
  .object({
    saleDate: z.iso.date("Choose the sale date"),
    cash: amount("Cash"),
    upi: amount("UPI"),
    card: amount("Card"),
    other: amount("Other"),
    note: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(500).optional()),
  })
  .refine((s) => paymentFields.some((f) => Number(s[f]) > 0), { message: "Enter at least one amount." });
export type SaleInput = z.infer<typeof saleSchema>;
