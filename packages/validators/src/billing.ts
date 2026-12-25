import { z } from "zod";
import { isCalendarDate } from "./dates";

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v ?? undefined);
const amount = z.preprocess((v) => (v === "" || v == null ? "0" : v), z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter a valid amount"));

/** A line quantity: more than zero, at most 999, up to three decimals (0.5, 1.25, 0.375). */
export const quantity = z.number("Enter a quantity").positive("Quantity must be more than 0").max(999, "Quantity can be at most 999").refine((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, "Use at most 3 decimals in a quantity");

export const tableSchema = z.object({
  area: z.preprocess(blankToUndefined, z.string().trim().max(60).default("Main")),
  name: z.string().trim().min(1, "Give the table a name or number").max(40),
});
export type TableInput = z.infer<typeof tableSchema>;

export const orderTypeSchema = z.enum(["DINE_IN", "TAKEAWAY", "DELIVERY"]);

/** A KOT: the new items to send to the kitchen. Opens the order when `orderId` is missing. */
export const kotSchema = z.object({
  orderId: z.uuid().optional(),
  type: orderTypeSchema,
  tableId: z.uuid().optional(),
  customerName: z.preprocess(blankToUndefined, z.string().trim().max(120).optional()),
  customerPhone: z.preprocess(blankToUndefined, z.string().trim().regex(/^[0-9+ -]{6,20}$/, "Enter a valid phone number").optional()),
  persons: z.number().int().min(1).max(99).optional(),
  orderNote: z.preprocess(blankToUndefined, z.string().trim().max(300).optional()),
  packingCharge: amount.optional(),
  tip: amount.optional(),
  items: z.array(z.object({
    menuItemId: z.uuid(),
    variantId: z.uuid().optional(),
    qty: quantity,
    note: z.preprocess(blankToUndefined, z.string().trim().max(200).optional()),
  })).min(1, "Add at least one item").max(100),
}).refine((input) => !input.orderId || (input.packingCharge === undefined && input.tip === undefined), {
  message: "Set packing charges and tips separately on an existing order.",
});
export type KotInput = z.infer<typeof kotSchema>;
export const billItemsSchema = kotSchema.and(z.object({ discount: amount.optional() }));
export type BillItemsInput = z.infer<typeof billItemsSchema>;

/** Details of a running order that can change at any time: who it is for, how many guests, a note for the kitchen. */
export const orderDetailsSchema = z.object({
  customerName: z.preprocess(blankToUndefined, z.string().trim().max(120).optional()),
  customerPhone: z.preprocess(blankToUndefined, z.string().trim().regex(/^[0-9+ -]{6,20}$/, "Enter a valid phone number").optional()),
  persons: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number("Enter the number of persons").int().min(1, "At least 1 person").max(99).optional()),
  note: z.preprocess(blankToUndefined, z.string().trim().max(300).optional()),
});
export type OrderDetailsInput = z.infer<typeof orderDetailsSchema>;

export const discountSchema = z.object({ discount: amount });
export const tipSchema = z.object({ tip: amount });
export const packingSchema = z.object({ packingCharge: amount });

export const settleSchema = z.object({ cash: amount, upi: amount, card: amount, other: amount, tip: amount.optional() });
export type SettleInput = z.infer<typeof settleSchema>;

export const cancelSchema = z.object({ reason: z.string().trim().min(3, "Say why the order is cancelled").max(300) });

/** Correcting a settled bill: its discount and how it was paid. Items never change here. */
export const billEditSchema = z.object({ discount: amount, cash: amount, upi: amount, card: amount, other: amount });
export type BillEditInput = z.infer<typeof billEditSchema>;

const optionalText = (max: number) => z.preprocess(blankToUndefined, z.string().trim().max(max).optional());
/** Date and time as typed in the Orders search, read as Indian time. */
const localDateTime = z.preprocess(blankToUndefined, z.string().refine(
  (value) => isCalendarDate(value.slice(0, 10)) && /^T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.slice(10)),
  "Enter a valid date and time",
).optional());

/** Filters of the Orders screen. Without a date range it lists the last three days. */
export const orderSearchSchema = z.object({
  from: localDateTime,
  to: localDateTime,
  billNo: z.preprocess((v) => (blankToUndefined(v) === undefined ? undefined : Number(v)), z.number("Enter a valid bill number").int().min(1).optional()),
  table: optionalText(40),
  customerName: optionalText(120),
  mobile: optionalText(20),
  payment: z.preprocess(blankToUndefined, z.enum(["all", "cash", "upi", "card", "other", "part"]).default("all")),
  status: z.preprocess(blankToUndefined, z.enum(["all", "BILLED", "SETTLED", "CANCELLED"]).default("all")),
  type: z.preprocess(blankToUndefined, z.enum(["all", "DINE_IN", "TAKEAWAY", "DELIVERY"]).default("all")),
  sort: z.preprocess(blankToUndefined, z.enum(["latest", "oldest", "billHigh", "billLow", "totalHigh", "totalLow"]).default("latest")),
  page: z.preprocess((v) => (blankToUndefined(v) === undefined ? 1 : Number(v)), z.number().int().min(1).max(100000)),
  size: z.preprocess((v) => (blankToUndefined(v) === undefined ? 25 : Number(v)), z.number().int().refine((n) => [10, 25, 50, 100].includes(n), "Choose a valid page size")),
  totalOp: z.preprocess(blankToUndefined, z.enum(["eq", "gt", "lt"]).default("eq")),
  total: z.preprocess(blankToUndefined, z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter a valid total").optional()),
});
export type OrderSearchInput = z.infer<typeof orderSearchSchema>;
