import { z } from "zod";

export const PASSWORD_HINT = "At least 10 characters, with at least one letter and one number.";

export const PIN_HINT = "Exactly 6 digits.";

export const pinSchema = z.string().regex(/^\d{6}$/, "PIN must be exactly 6 digits");

/** Owners sign in with a password; every other role uses a 6-digit PIN. */
export function credentialIssue(role: string, value: string) {
  const parsed = (role === "OWNER" ? passwordSchema : pinSchema).safeParse(value);
  return parsed.success ? null : parsed.error.issues[0]?.message ?? "Enter a valid credential";
}

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const outletCodeSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{4,10}$/, "Outlet ID must be 4–10 digits, numbers only (e.g. 1001)");

export const usernameSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_.]{3,40}$/, "Username must be 3–40 letters, numbers, dots or underscores");

export const roleSchema = z.enum(["OWNER", "MANAGER", "INVENTORY_MANAGER", "ACCOUNTANT", "BILLER", "WAITER", "STAFF"]);

export const createOutletSchema = z.object({
  name: z.string().trim().min(2, "Outlet name must be at least 2 characters").max(160),
  ownerName: z.string().trim().min(2, "Owner name must be at least 2 characters").max(160),
  ownerEmail: z.email("Enter a valid owner email"),
  ownerPassword: passwordSchema,
  /** Comma or newline separated, e.g. "Maya Food Court, Maya Sweets". Main Sub Outlet is created automatically. */
  subOutlets: z.string().max(1000).optional().transform((v) => (v ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean)),
});

export const staffSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(160),
  email: z.email("Enter a valid email"),
  username: usernameSchema,
  /** A 6-digit PIN, or a password when the role is Owner (checked with credentialIssue). */
  password: z.string().min(6),
  role: roleSchema,
  /** Required for billers, waiters and staff (checked in the action); ignored for other roles. */
  subOutletId: z.preprocess((v) => (v === "" ? undefined : v), z.uuid("Choose a sub-outlet").optional()),
});

/** The first validation problem as one readable sentence. */
export function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Check the form and try again.";
}

/** URL-safe slug from an outlet name, e.g. "Brew Lane Café" -> "brew-lane-cafe". */
export function slugify(name: string) {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100) || "outlet"
  );
}

/** Owner edit of a staff member. Username is fixed (it is how they sign in), and owners are never edited here. */
export const staffEditSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(160),
  email: z.email("Enter a valid email"),
  role: roleSchema.exclude(["OWNER"], { message: "Choose a role" }),
  subOutletId: z.preprocess((v) => (v === "" ? undefined : v), z.uuid("Choose a sub-outlet").optional()),
});
