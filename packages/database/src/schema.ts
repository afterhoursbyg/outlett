import type { DineInOrdering, MenuDetails } from "@outlett/types/menu";
export type { DineInOrdering } from "@outlett/types/menu";
import { sql } from "drizzle-orm";
import {
  boolean,
  bytea,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const quantity = (name: string) => numeric(name, { precision: 14, scale: 3 });
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
const unitCost = (name: string) => numeric(name, { precision: 14, scale: 4 });
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const outletStatus = pgEnum("outlet_status", ["ACTIVE", "SUSPENDED", "DISABLED"]);
export const userStatus = pgEnum("user_status", ["ACTIVE", "LOCKED", "DISABLED"]);
export const membershipRole = pgEnum("membership_role", ["OWNER", "MANAGER", "BILLER", "WAITER", "INVENTORY_MANAGER", "ACCOUNTANT", "STAFF"]);
/** Raw materials are ingredients and supplies; products are finished goods (only stocked where the sub-outlet turns product stock on). */
export const itemKind = pgEnum("item_kind", ["RAW_MATERIAL", "PRODUCT"]);
export const membershipStatus = pgEnum("membership_status", ["ACTIVE", "INVITED", "DISABLED"]);
export const documentStatus = pgEnum("document_status", ["DRAFT", "PENDING_APPROVAL", "POSTED", "REVERSED", "CANCELLED"]);
export const transferStatus = pgEnum("transfer_status", ["DRAFT", "DISPATCHED", "PARTIALLY_RECEIVED", "ACCEPTED", "REJECTED", "DISCREPANCY_OPEN"]);
/** KITCHEN: store issues stock to its own kitchen (immediate). SUB_OUTLET: one sub-outlet sends to another, which must accept. */
export const transferType = pgEnum("transfer_type", ["KITCHEN", "SUB_OUTLET"]);
/** Items a receiver rejected wait as a return until an inventory manager, manager or owner checks it. */
export const returnStatus = pgEnum("return_status", ["PENDING", "CONFIRMED", "DECLINED"]);
export const wastageReason = pgEnum("wastage_reason", ["SPOILAGE", "EXPIRY", "BREAKAGE", "SAMPLE", "STAFF_MEAL", "OTHER"]);
export const countStatus = pgEnum("count_status", ["DRAFT", "IN_PROGRESS", "SUBMITTED", "CLOSED"]);
export const countFrequency = pgEnum("count_frequency", ["DAILY", "WEEKLY", "MONTHLY", "AD_HOC"]);
export const movementType = pgEnum("movement_type", ["OPENING", "PURCHASE", "PURCHASE_RETURN", "TRANSFER_OUT", "TRANSFER_IN", "TRANSIT_RETURN", "WASTAGE", "ADJUSTMENT", "COUNT_VARIANCE", "CONSUMPTION", "KITCHEN_ISSUE"]);
export const notificationType = pgEnum("notification_type", ["LOW_STOCK", "EXPIRY", "TRANSFER_WAITING", "LINK_REQUEST", "APPROVAL_REQUIRED", "COUNT_OVERDUE", "SYSTEM"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  username: varchar("username", { length: 100 }).unique(),
  displayUsername: varchar("display_username", { length: 100 }),
  email: varchar("email", { length: 320 }).notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  platformAdmin: boolean("platform_admin").default(false).notNull(),
  status: userStatus("status").default("ACTIVE").notNull(),
  mustChangePassword: boolean("must_change_password").default(false).notNull(),
  /** Wrong PIN or password attempts since the last good sign-in; staff are locked after 5. */
  failedSignIns: integer("failed_sign_ins").default(0).notNull(),
  twoFactorEnabled: boolean("two_factor_enabled").default(false).notNull(),
  role: varchar("role", { length: 80 }).default("user").notNull(),
  banned: boolean("banned").default(false).notNull(),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  impersonatedBy: uuid("impersonated_by"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  idToken: text("id_token"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("accounts_user_idx").on(t.userId)]);

export const verifications = pgTable("verifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const twoFactors = pgTable("two_factors", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean("verified").default(false).notNull(),
  failedVerificationCount: integer("failed_verification_count").default(0).notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
}, (t) => [index("two_factors_user_idx").on(t.userId)]);

export const outlets = pgTable("outlets", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  /** The Outlet ID staff type at sign-in: 4–10 digits. It also prefixes staff usernames ("1001.meena"). */
  outletCode: varchar("outlet_code", { length: 24 }).notNull().unique(),
  status: outletStatus("status").default("ACTIVE").notNull(),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
}, (t) => [check("outlets_code_digits", sql`${t.outletCode} ~ '^[0-9]{6}$' and ${t.outletCode} <> '000000'`)]);

export const outletSettings = pgTable("outlet_settings", {
  outletId: uuid("outlet_id").primaryKey().references(() => outlets.id, { onDelete: "cascade" }),
  timezone: varchar("timezone", { length: 64 }).default("Asia/Kolkata").notNull(),
  currency: varchar("currency", { length: 3 }).default("INR").notNull(),
  wastageApprovalThreshold: money("wastage_approval_threshold").default("0").notNull(),
  adjustmentApprovalThreshold: money("adjustment_approval_threshold").default("0").notNull(),
  allowNegativeStock: boolean("allow_negative_stock").default(false).notNull(),
  transferReminderHours: integer("transfer_reminder_hours").default(24).notNull(),
  countFrequency: countFrequency("count_frequency").default("WEEKLY").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Areas inside an outlet (e.g. MFC -> Maya Food Court, Maya Sweets). Each keeps
 * its own stock, purchases, wastage and daily closing; users and the item
 * catalog stay at the outlet level.
 */
export const subOutlets = pgTable("sub_outlets", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  name: varchar("name", { length: 120 }).notNull(),
  active: boolean("active").default(true).notNull(),
  /** Internal stock location for outlet purchases and issues. It holds raw materials only. */
  outletStock: boolean("outlet_stock").default(false).notNull(),
  liveViewEnabled: boolean("live_view_enabled").default(true).notNull(),
  pickupEnabled: boolean("pickup_enabled").default(true).notNull(),
  deliveryEnabled: boolean("delivery_enabled").default(true).notNull(),
  dineInEnabled: boolean("dine_in_enabled").default(true).notNull(),
  dineInQrEnabled: boolean("dine_in_qr_enabled").default(false).notNull(),
  /** When on, this sub-outlet keeps a separate stock of products next to its raw materials. Never on for Outlet Store. */
  productStockEnabled: boolean("product_stock_enabled").default(false).notNull(),
  /** Days on or before this date are closed: no entries can be dated into them. */
  closingLockDate: date("closing_lock_date"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  /** Last rename, activation change or product stock change; null until the first. */
  updatedAt: timestamp("updated_at", { withTimezone: true }),
}, (t) => [
  unique("sub_outlets_outlet_id_id_unique").on(t.outletId, t.id),
  uniqueIndex("sub_outlets_outlet_name_unique").on(t.outletId, sql`lower(${t.name})`),
  uniqueIndex("sub_outlets_one_outlet_stock").on(t.outletId).where(sql`${t.outletStock}`),
  check("sub_outlets_store_no_products", sql`not (${t.outletStock} and ${t.productStockEnabled})`),
]);

export const memberships = pgTable("memberships", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id, { onDelete: "cascade" }),
  role: membershipRole("role").notNull(),
  status: membershipStatus("status").default("ACTIVE").notNull(),
  /** Fixed monthly pay for this staff member; null until the owner or accountant sets it. */
  monthlySalary: money("monthly_salary"),
  /** Billers, waiters and staff work in one sub-outlet and can only see that one. Null for roles that see every sub-outlet. */
  subOutletId: uuid("sub_outlet_id").references(() => subOutlets.id),
  /** Legacy membership grants retained for Dashboard compatibility. Standalone access uses billingAppAssignments. */
  billingPermissions: text("billing_permissions").array(),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.outletId] }), index("memberships_outlet_idx").on(t.outletId)]);

/** Standalone app access is separate from the member's Dashboard role and location. */
export const billingAppAssignments = pgTable("billing_app_assignments", {
  outletId: uuid("outlet_id").notNull(),
  userId: uuid("user_id").notNull(),
  role: text("role").$type<"BILLER" | "WAITER">().notNull(),
  subOutletId: uuid("sub_outlet_id").notNull(),
  permissions: text("permissions").array().notNull(),
  pinHash: text("pin_hash"),
}, (t) => [
  primaryKey({ columns: [t.outletId, t.userId, t.role] }),
  foreignKey({
    name: "billing_app_assignments_membership_fk",
    columns: [t.userId, t.outletId],
    foreignColumns: [memberships.userId, memberships.outletId],
  }).onDelete("cascade"),
  foreignKey({
    name: "billing_app_assignments_location_fk",
    columns: [t.outletId, t.subOutletId],
    foreignColumns: [subOutlets.outletId, subOutlets.id],
  }).onDelete("cascade"),
  check("billing_app_assignments_role_check", sql`${t.role} in ('BILLER', 'WAITER')`),
  index("billing_app_assignments_user_role_idx").on(t.userId, t.role),
]);

export const salaryStatus = pgEnum("salary_status", ["UNPAID", "PAID"]);
export const paymentMethod = pgEnum("payment_method", ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"]);

/** One row per staff member per month once it is settled (a missing row means unpaid). */
export const salaryPayments = pgTable("salary_payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  /** First day of the month the salary is for. */
  month: date("month").notNull(),
  /** The salary due for that month, frozen when it was settled. */
  amountDue: money("amount_due").notNull(),
  status: salaryStatus("status").default("UNPAID").notNull(),
  /** What was actually paid; differs from amountDue only with a reason. */
  settledAmount: money("settled_amount"),
  reason: text("reason"),
  /** How it was paid; empty only on payments recorded before this was captured. */
  paymentMethod: paymentMethod("payment_method"),
  paidOn: date("paid_on"),
  updatedBy: uuid("updated_by").references(() => users.id),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("salary_payments_user_month_unique").on(t.outletId, t.userId, t.month), index("salary_payments_outlet_month_idx").on(t.outletId, t.month)]);

/** Money handed over before payday against one month's salary; it comes off the balance when the month is settled. */
export const salaryAdvances = pgTable("salary_advances", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  /** First day of the month the advance counts against. */
  month: date("month").notNull(),
  amount: money("amount").notNull(),
  paymentMethod: paymentMethod("payment_method").notNull(),
  paidOn: date("paid_on").notNull(),
  note: text("note"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index("salary_advances_user_month_idx").on(t.outletId, t.userId, t.month), check("salary_advances_amount_positive", sql`${t.amount} > 0`)]);

export const salaryRequestKind = pgEnum("salary_request_kind", ["SALARY_SET", "ADVANCE_ADD", "ADVANCE_EDIT", "ADVANCE_DELETE", "SALARY_PAY"]);
export const salaryRequestStatus = pgEnum("salary_request_status", ["PENDING", "APPROVED", "REJECTED"]);

/**
 * A salary or advance change the owner proposes and the accountant must approve
 * before it takes effect. `payload` holds the proposed values, `snapshot` what
 * they replace at the time of the request.
 */
export const salaryRequests = pgTable("salary_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  kind: salaryRequestKind("kind").notNull(),
  /** The staff member the change is about. */
  userId: uuid("user_id").notNull().references(() => users.id),
  /** The advance being edited or deleted; empty for salary changes. Kept without a foreign key so the request survives the advance. */
  advanceId: uuid("advance_id"),
  /** First day of the month, for advance changes. */
  month: date("month"),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  status: salaryRequestStatus("status").default("PENDING").notNull(),
  requestedBy: uuid("requested_by").notNull().references(() => users.id),
  requestedAt: createdAt(),
  decidedBy: uuid("decided_by").references(() => users.id),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decisionNote: text("decision_note"),
}, (t) => [
  index("salary_requests_outlet_status_idx").on(t.outletId, t.status, t.requestedAt),
  // One open request per target, so two people cannot queue conflicting changes.
  uniqueIndex("salary_requests_open_unique").on(t.outletId, t.userId, t.kind, sql`coalesce(${t.advanceId}, '00000000-0000-0000-0000-000000000000'::uuid)`).where(sql`${t.status} = 'PENDING'`),
]);

export const saleRequestStatus = pgEnum("sale_request_status", ["PENDING", "APPROVED", "REJECTED"]);

/** A sub-outlet's sale for one day, split by how customers paid. One row per sub-outlet per day. */
export const sales = pgTable("sales", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  saleDate: date("sale_date").notNull(),
  cash: money("cash").default("0").notNull(),
  upi: money("upi").default("0").notNull(),
  card: money("card").default("0").notNull(),
  other: money("other").default("0").notNull(),
  note: text("note"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  /** Set when an approved edit changed the sale; null until then. */
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("sales_sub_outlet_date_unique").on(t.subOutletId, t.saleDate),
  index("sales_outlet_date_idx").on(t.outletId, t.saleDate),
  check("sales_amounts_not_negative", sql`${t.cash} >= 0 and ${t.upi} >= 0 and ${t.card} >= 0 and ${t.other} >= 0`),
]);

/**
 * A change to a saved sale. It only takes effect once the accountant approves
 * it; until then the sale keeps its saved figures.
 */
export const saleEditRequests = pgTable("sale_edit_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  saleId: uuid("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
  cash: money("cash").notNull(),
  upi: money("upi").notNull(),
  card: money("card").notNull(),
  other: money("other").notNull(),
  note: text("note"),
  status: saleRequestStatus("status").default("PENDING").notNull(),
  requestedBy: uuid("requested_by").notNull().references(() => users.id),
  requestedAt: createdAt(),
  decidedBy: uuid("decided_by").references(() => users.id),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decisionNote: text("decision_note"),
}, (t) => [
  index("sale_edit_requests_outlet_status_idx").on(t.outletId, t.status, t.requestedAt),
  // One open request per sale, so two people cannot queue conflicting changes.
  uniqueIndex("sale_edit_requests_open_unique").on(t.saleId).where(sql`${t.status} = 'PENDING'`),
  check("sale_edit_requests_amounts_not_negative", sql`${t.cash} >= 0 and ${t.upi} >= 0 and ${t.card} >= 0 and ${t.other} >= 0`),
]);

export const items = pgTable("items", {
  id: uuid("id").defaultRandom().primaryKey(),
  /** One catalog per outlet: every sub-outlet sees the same items, each with its own stock balance. */
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  code: varchar("code", { length: 40 }).notNull(),
  kind: itemKind("kind").default("RAW_MATERIAL").notNull(),
  name: varchar("name", { length: 180 }).notNull(),
  categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: "restrict" }),
  baseUnitId: uuid("base_unit_id").notNull().references(() => units.id, { onDelete: "restrict" }),
  /** Stock at or below this quantity raises a low-stock alert; 0 turns the alert off. */
  lowStockAlert: quantity("low_stock_alert").default("0").notNull(),
  parLevel: quantity("par_level"),
  active: boolean("active").default(true).notNull(),
  /** Set when a deactivated item is deleted but has history; hidden everywhere except past records. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("items_outlet_code_unique").on(t.outletId, t.code), index("items_outlet_name_idx").on(t.outletId, t.name)]);

/** Groups on a sub-outlet's menu (Momos, Rolls, ...). Per sub-outlet, like the menu itself. */
export const menuCategories = pgTable("menu_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  name: varchar("name", { length: 120 }).notNull(),
  /** Place in the list, set by drag and drop; the billing app shows categories in this order. */
  position: integer("position").default(0).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("menu_categories_sub_outlet_name_unique").on(t.subOutletId, sql`lower(${t.name})`)]);

/** Reusable variant names for a sub-outlet menu. Prices are set on each item. */
export const menuVariants = pgTable("menu_variants", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  name: varchar("name", { length: 80 }).notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
}, (t) => [uniqueIndex("menu_variants_sub_outlet_name_unique").on(t.subOutletId, sql`lower(${t.name})`)]);

export const menuTaxes = pgTable("menu_taxes", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  name: varchar("name", { length: 80 }).notNull(),
  percent: numeric("percent", { precision: 4, scale: 2 }).notNull(),
}, (t) => [
  unique("menu_taxes_outlet_id_id_unique").on(t.outletId, t.id),
  uniqueIndex("menu_taxes_outlet_name_unique").on(t.outletId, sql`lower(${t.name})`),
  check("menu_taxes_percent_nonnegative", sql`${t.percent} >= 0`),
]);

/** Dishes a sub-outlet sells. Each sub-outlet keeps its own menu; Outlet Store has none. */
export const menuItems = pgTable("menu_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  name: varchar("name", { length: 160 }).notNull(),
  /** Selling price; empty until someone sets it. */
  price: money("price"),
  /** First assigned tax. Additional rates are linked through menuItemAdditionalTaxes. */
  taxId: uuid("tax_id"),
  /** Combined rate applied to future orders. */
  taxPercent: numeric("tax_percent", { precision: 5, scale: 2 }).default("0").notNull(),
  categoryId: uuid("category_id").notNull().references(() => menuCategories.id, { onDelete: "restrict" }),
  /** Quick code for the counter, e.g. vsm; unique per sub-outlet when set. */
  shortCode: varchar("short_code", { length: 20 }),
  /** Place in the list, set by drag and drop; the billing app shows items in this order. */
  position: integer("position").default(0).notNull(),
  details: jsonb("details").$type<MenuDetails>().default({}).notNull(),
  active: boolean("active").default(true).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  /** Last edit to the name, price, status or recipe; null until the first. */
  updatedAt: timestamp("updated_at", { withTimezone: true }),
}, (t) => [
  foreignKey({
    name: "menu_items_outlet_tax_fk",
    columns: [t.outletId, t.taxId],
    foreignColumns: [menuTaxes.outletId, menuTaxes.id],
  }),
  unique("menu_items_outlet_id_id_unique").on(t.outletId, t.id),
  uniqueIndex("menu_items_sub_outlet_name_unique").on(t.subOutletId, sql`lower(${t.name})`),
  uniqueIndex("menu_items_sub_outlet_short_code_unique").on(t.subOutletId, sql`lower(${t.shortCode})`).where(sql`${t.shortCode} is not null`),
  index("menu_items_outlet_idx").on(t.outletId),
  check("menu_items_price_not_negative", sql`${t.price} is null or ${t.price} >= 0`),
]);

export const menuItemAdditionalTaxes = pgTable("menu_item_additional_taxes", {
  outletId: uuid("outlet_id").notNull(),
  menuItemId: uuid("menu_item_id").notNull(),
  taxId: uuid("tax_id").notNull(),
}, (t) => [
  primaryKey({ columns: [t.menuItemId, t.taxId] }),
  foreignKey({
    name: "menu_item_additional_taxes_item_fk",
    columns: [t.outletId, t.menuItemId],
    foreignColumns: [menuItems.outletId, menuItems.id],
  }).onDelete("cascade"),
  foreignKey({
    name: "menu_item_additional_taxes_tax_fk",
    columns: [t.outletId, t.taxId],
    foreignColumns: [menuTaxes.outletId, menuTaxes.id],
  }),
  index("menu_item_additional_taxes_outlet_tax_idx").on(t.outletId, t.taxId),
]);


/** What goes into one portion of a menu item: a catalog item and its quantity in that item's base unit. */
export const recipeLines = pgTable("recipe_lines", {
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  menuItemId: uuid("menu_item_id").notNull().references(() => menuItems.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id),
  qty: quantity("qty").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.menuItemId, t.itemId] }), index("recipe_lines_item_idx").on(t.itemId), check("recipe_lines_qty_positive", sql`${t.qty} > 0`)]);

/** Units of measure shared by every sub-outlet of an outlet, e.g. Kilogram (kg), Packet (pkt). */
export const units = pgTable("units", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  name: varchar("name", { length: 60 }).notNull(),
  symbol: varchar("symbol", { length: 12 }).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  /** Last time the name or symbol was edited; null until the first edit. */
  updatedAt: timestamp("updated_at", { withTimezone: true }),
}, (t) => [uniqueIndex("units_outlet_symbol_unique").on(t.outletId, sql`lower(${t.symbol})`)]);

/** Raw material categories shared by every sub-outlet of an outlet. */
export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  name: varchar("name", { length: 100 }).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  /** Last time the category was renamed; null until the first rename. */
  updatedAt: timestamp("updated_at", { withTimezone: true }),
}, (t) => [uniqueIndex("categories_outlet_name_unique").on(t.outletId, sql`lower(${t.name})`)]);

export const suppliers = pgTable("suppliers", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  name: varchar("name", { length: 180 }).notNull(),
  phone: varchar("phone", { length: 24 }),
  paymentTerms: text("payment_terms"),
  accountHolder: varchar("account_holder", { length: 180 }),
  bankName: varchar("bank_name", { length: 120 }),
  accountNumber: varchar("account_number", { length: 34 }),
  ifsc: varchar("ifsc", { length: 11 }),
  branch: varchar("branch", { length: 120 }),
  paymentQr: bytea("payment_qr"),
  paymentQrType: varchar("payment_qr_type", { length: 40 }),
  active: boolean("active").default(true).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index("suppliers_outlet_name_idx").on(t.outletId, t.name)]);

/** Raw materials a supplier provides. */
export const supplierItems = pgTable("supplier_items", {
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  supplierId: uuid("supplier_id").notNull().references(() => suppliers.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.supplierId, t.itemId] })]);

export const purchases = pgTable("purchases", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  invoiceDate: date("invoice_date").notNull(),
  status: documentStatus("status").default("DRAFT").notNull(),
  grandTotal: money("grand_total").default("0").notNull(),
  notes: text("notes"),
  postedAt: timestamp("posted_at", { withTimezone: true }),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index("purchases_outlet_date_idx").on(t.outletId, t.invoiceDate)]);

export const purchaseLines = pgTable("purchase_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  purchaseId: uuid("purchase_id").notNull().references(() => purchases.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id),
  unitId: uuid("unit_id").notNull().references(() => units.id, { onDelete: "restrict" }),
  qty: quantity("qty").notNull(),
  qtyBase: quantity("qty_base").notNull(),
  rate: unitCost("rate").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [check("purchase_lines_qty_positive", sql`${t.qty} > 0 AND ${t.qtyBase} > 0`)]);

export const transfers = pgTable("transfers", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  transferNo: varchar("transfer_no", { length: 40 }).notNull(),
  type: transferType("type").notNull(),
  fromSubOutletId: uuid("from_sub_outlet_id").notNull().references(() => subOutlets.id),
  /** Null for a kitchen issue. */
  toSubOutletId: uuid("to_sub_outlet_id").references(() => subOutlets.id),
  status: transferStatus("status").default("DISPATCHED").notNull(),
  occurredOn: date("occurred_on").notNull(),
  note: text("note"),
  dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  respondedBy: uuid("responded_by").references(() => users.id),
  /** Outlet Store issues: the Biller, Waiter or Staff member who must accept the stock at the receiving sub-outlet. */
  receiverId: uuid("receiver_id").references(() => users.id),
  /**
   * Set when the receiver rejected some items. PENDING: waiting to be checked. CONFIRMED: the items
   * came back to Outlet Store. DECLINED: the return was wrong, so the sub-outlet keeps them.
   */
  returnStatus: returnStatus("return_status"),
  returnDecidedBy: uuid("return_decided_by").references(() => users.id),
  returnDecidedAt: timestamp("return_decided_at", { withTimezone: true }),
  returnNote: text("return_note"),
  rejectionReason: text("rejection_reason"),
  idempotencyKey: text("idempotency_key").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("transfers_outlet_no_unique").on(t.outletId, t.transferNo),
  uniqueIndex("transfers_outlet_idempotency_unique").on(t.outletId, t.idempotencyKey),
  index("transfers_from_status_idx").on(t.fromSubOutletId, t.status),
  index("transfers_to_status_idx").on(t.toSubOutletId, t.status),
  check("transfers_different_sub_outlets", sql`${t.toSubOutletId} is null or ${t.fromSubOutletId} <> ${t.toSubOutletId}`),
  check("transfers_kind_matches", sql`(${t.type} = 'KITCHEN') = (${t.toSubOutletId} is null)`),
]);

export const transferLines = pgTable("transfer_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  transferId: uuid("transfer_id").notNull().references(() => transfers.id, { onDelete: "cascade" }),
  /** The same outlet-wide item leaves the sender and enters the receiver. */
  itemId: uuid("item_id").notNull().references(() => items.id),
  qty: quantity("qty").notNull(),
  /** How much of this line the receiver rejected (it waits as a return); the rest was accepted. */
  rejectedQty: quantity("rejected_qty").default("0").notNull(),
  unitCost: unitCost("unit_cost").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [check("transfer_lines_qty_positive", sql`${t.qty} > 0`), check("transfer_lines_rejected_within_qty", sql`${t.rejectedQty} >= 0 and ${t.rejectedQty} <= ${t.qty}`)]);

export const wastageEntries = pgTable("wastage_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  qtyBase: quantity("qty_base").notNull(),
  reason: wastageReason("reason").notNull(),
  note: text("note"),
  photoKey: text("photo_key"),
  costSnapshot: unitCost("cost_snapshot").notNull(),
  status: documentStatus("status").default("DRAFT").notNull(),
  /** Reported by staff: always waits for an inventory manager, manager or owner to approve. */
  staffRequest: boolean("staff_request").default(false).notNull(),
  occurredOn: date("occurred_on").notNull(),
  approvedBy: uuid("approved_by").references(() => users.id),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index("wastage_outlet_date_idx").on(t.outletId, t.occurredOn), check("wastage_qty_positive", sql`${t.qtyBase} > 0`)]);

export const adjustments = pgTable("adjustments", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  qtyBase: quantity("qty_base").notNull(),
  reason: text("reason").notNull(),
  status: documentStatus("status").default("PENDING_APPROVAL").notNull(),
  occurredOn: date("occurred_on").notNull(),
  approvedBy: uuid("approved_by").references(() => users.id),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [check("adjustments_qty_nonzero", sql`${t.qtyBase} <> 0`)]);

export const stockCounts = pgTable("stock_counts", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  countDate: date("count_date").notNull(),
  frequency: countFrequency("frequency").notNull(),
  blindCount: boolean("blind_count").default(false).notNull(),
  status: countStatus("status").default("DRAFT").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("stock_counts_sub_outlet_date_unique").on(t.subOutletId, t.countDate)]);

export const stockCountLines = pgTable("stock_count_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  stockCountId: uuid("stock_count_id").notNull().references(() => stockCounts.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id),
  expectedQty: quantity("expected_qty").notNull(),
  countedQty: quantity("counted_qty"),
  varianceQty: quantity("variance_qty"),
  note: text("note"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("stock_count_lines_item_unique").on(t.stockCountId, t.itemId)]);

export const stockMovements = pgTable("stock_movements", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  type: movementType("type").notNull(),
  qtyBase: quantity("qty_base").notNull(),
  unitCost: unitCost("unit_cost").notNull(),
  occurredOn: date("occurred_on").notNull(),
  sourceType: text("source_type").notNull(),
  sourceId: uuid("source_id").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  reversesId: uuid("reverses_id"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("stock_movements_idempotency_unique").on(t.outletId, t.idempotencyKey), index("stock_movements_item_date_idx").on(t.subOutletId, t.itemId, t.occurredOn), check("stock_movements_qty_nonzero", sql`${t.qtyBase} <> 0`)]);

export const stockBalances = pgTable("stock_balances", {
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  qtyOnHand: quantity("qty_on_hand").default("0").notNull(),
  avgCost: unitCost("avg_cost").default("0").notNull(),
  floorQty: quantity("floor_qty").default("0").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.subOutletId, t.itemId] }), check("stock_balances_floor_check", sql`${t.qtyOnHand} >= ${t.floorQty}`)]);


export const stockSnapshotsDaily = pgTable("stock_snapshots_daily", {
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  snapshotDate: date("snapshot_date").notNull(),
  openingQty: quantity("opening_qty").notNull(),
  closingQty: quantity("closing_qty").notNull(),
  avgCost: unitCost("avg_cost").notNull(),
  value: money("value").notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.subOutletId, t.itemId, t.snapshotDate] })]);

export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  type: notificationType("type").notNull(),
  title: varchar("title", { length: 180 }).notNull(),
  message: text("message").notNull(),
  entityType: text("entity_type"),
  entityId: uuid("entity_id"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("notifications_user_unread_idx").on(t.userId, t.readAt)]);

export const alertState = pgTable("alert_state", {
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  type: notificationType("type").notNull(),
  active: boolean("active").default(true).notNull(),
  lastRaisedAt: timestamp("last_raised_at", { withTimezone: true }).defaultNow().notNull(),
  recoveredAt: timestamp("recovered_at", { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.subOutletId, t.itemId, t.type] })]);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").references(() => outlets.id),
  actorId: uuid("actor_id").notNull().references(() => users.id),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 80 }).notNull(),
  entityId: uuid("entity_id"),
  reason: text("reason"),
  before: jsonb("before"),
  after: jsonb("after"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  adminAction: boolean("admin_action").default(false).notNull(),
  createdAt: createdAt(),
}, (t) => [index("audit_log_outlet_date_idx").on(t.outletId, t.createdAt)]);

export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  operation: varchar("operation", { length: 100 }).notNull(),
  response: jsonb("response"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/* Billing ------------------------------------------------------------------------ */

export const orderType = pgEnum("order_type", ["DINE_IN", "TAKEAWAY", "DELIVERY"]);
/** OPEN = running (KOTs sent), BILLED = bill printed, waiting for payment. */
export const orderStatus = pgEnum("order_status", ["OPEN", "BILLED", "SETTLED", "CANCELLED"]);

/** Tables of a sub-outlet, grouped by area (Main hall, Terrace, ...). */
export const diningTables = pgTable("dining_tables", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  area: varchar("area", { length: 60 }).default("Main").notNull(),
  dineInOrdering: jsonb("dine_in_ordering").$type<DineInOrdering>(),
  name: varchar("name", { length: 40 }).notNull(),
  active: boolean("active").default(true).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("dining_tables_sub_outlet_name_unique").on(t.subOutletId, sql`lower(${t.area})`, sql`lower(${t.name})`),
]);

/** One order from first KOT to settled bill. Order numbers restart every day per sub-outlet. */
export const orders = pgTable("orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  subOutletId: uuid("sub_outlet_id").notNull().references(() => subOutlets.id),
  businessDate: date("business_date").notNull(),
  orderNo: integer("order_no").notNull(),
  type: orderType("type").notNull(),
  tableId: uuid("table_id").references(() => diningTables.id),
  status: orderStatus("status").default("OPEN").notNull(),
  customerName: varchar("customer_name", { length: 120 }),
  customerPhone: varchar("customer_phone", { length: 20 }),
  /** Number of guests at the table. */
  persons: integer("persons"),
  note: text("note"),
  /** How many KOTs have been sent for this order. */
  kotCount: integer("kot_count").default(0).notNull(),
  subtotal: money("subtotal").default("0").notNull(),
  discount: money("discount").default("0").notNull(),
  /** Added to the bill for packed orders. */
  packingCharge: money("packing_charge").default("0").notNull(),
  /** Worked out from each line's tax percent, after discount. */
  tax: money("tax").default("0").notNull(),
  /** What rounding the bill to the nearest rupee added (or took away). */
  roundOff: money("round_off").default("0").notNull(),
  /** Collected on top of the bill; not part of sales. */
  tip: money("tip").default("0").notNull(),
  total: money("total").default("0").notNull(),
  /** How the bill was paid; filled on settle and always adds up to the total. */
  cash: money("cash").default("0").notNull(),
  upi: money("upi").default("0").notNull(),
  card: money("card").default("0").notNull(),
  other: money("other").default("0").notNull(),
  cancelReason: text("cancel_reason"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  billedBy: uuid("billed_by").references(() => users.id),
  billedAt: timestamp("billed_at", { withTimezone: true }),
  settledBy: uuid("settled_by").references(() => users.id),
  settledAt: timestamp("settled_at", { withTimezone: true }),
  cancelledBy: uuid("cancelled_by").references(() => users.id),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("orders_sub_outlet_day_no_unique").on(t.subOutletId, t.businessDate, t.orderNo),
  // A table holds one running order at a time.
  uniqueIndex("orders_one_running_per_table").on(t.tableId).where(sql`${t.status} in ('OPEN', 'BILLED') and ${t.tableId} is not null`),
  index("orders_outlet_idx").on(t.outletId),
  index("orders_sub_outlet_status_idx").on(t.subOutletId, t.status),
  check("orders_discount_range", sql`${t.discount} >= 0 and ${t.discount} <= ${t.subtotal}`),
]);

/** A line on an order. Name and price are copied from the menu so later menu edits never change an old bill. */
export const orderItems = pgTable("order_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  outletId: uuid("outlet_id").notNull().references(() => outlets.id),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  menuItemId: uuid("menu_item_id").references(() => menuItems.id, { onDelete: "set null" }),
  name: varchar("name", { length: 160 }).notNull(),
  price: money("price").notNull(),
  /** The item's tax percent when it was ordered. */
  taxPercent: numeric("tax_percent", { precision: 5, scale: 2 }).default("0").notNull(),
  /** Up to three decimals, for items sold by weight or in halves. */
  qty: numeric("qty", { precision: 10, scale: 3, mode: "number" }).notNull(),
  note: varchar("note", { length: 200 }),
  /** The KOT this line went to the kitchen on. */
  kotNo: integer("kot_no").notNull(),
  /** Removed after it was sent to the kitchen: kept for the record, left off the bill. */
  cancelled: boolean("cancelled").default(false).notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index("order_items_order_idx").on(t.orderId), check("order_items_qty_positive", sql`${t.qty} > 0`), check("order_items_price_not_negative", sql`${t.price} >= 0`)]);

export const outletLookupLimits = pgTable("outlet_lookup_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [index("outlet_lookup_limits_expires_idx").on(t.expiresAt)]);
