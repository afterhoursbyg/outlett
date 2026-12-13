/**
 * The billing reports the dashboard offers. This file is the list only (safe to import in the
 * browser); the queries live in `server/services/billing-reports.ts`, one per `key`.
 */
export type ReportColumn = { key: string; label: string; type?: "text" | "int" | /** A sold quantity: may have decimals. */ "qty" | "money" | "date" | "datetime" };
export type ReportGroupKey = "restaurant" | "order" | "item" | "category" | "customer" | "discount" | "other";
export type ReportDef = {
  key: string;
  group: ReportGroupKey;
  title: string;
  description: string;
  /** "outlet" reports cover every sub-outlet; the rest cover the sub-outlet chosen in the sidebar. */
  scope: "outlet" | "subOutlet";
  columns: ReportColumn[];
};

export const REPORT_GROUPS: { key: ReportGroupKey; title: string; description: string }[] = [
  { key: "restaurant", title: "All Restaurant Report", description: "Sales across every sub-outlet of this outlet." },
  { key: "order", title: "Order Related Reports", description: "Bills, order types, payments, tables and timings." },
  { key: "item", title: "Item Related Reports", description: "What sold, what did not, and what was removed." },
  { key: "category", title: "Category Related Reports", description: "Sales grouped by menu category." },
  { key: "customer", title: "Customer Related Reports", description: "Customers whose name or phone was taken on a bill." },
  { key: "discount", title: "Discount Related Reports", description: "Where discounts were given and how much." },
  { key: "other", title: "Others Reports", description: "Tips, KOTs and guests." },
];

const money = (key: string, label: string): ReportColumn => ({ key, label, type: "money" });
const int = (key: string, label: string): ReportColumn => ({ key, label, type: "int" });
const qty = (key: string, label: string): ReportColumn => ({ key, label, type: "qty" });
const text = (key: string, label: string): ReportColumn => ({ key, label });
const payModes = [money("cash", "Cash"), money("upi", "UPI"), money("card", "Card"), money("other", "Other")];

export const REPORTS: ReportDef[] = [
  { key: "restaurant-sales", group: "restaurant", scope: "outlet", title: "All Restaurant Sales Report", description: "Total sales of every sub-outlet.",
    columns: [text("subOutlet", "Sub-outlet"), int("bills", "Bills"), money("gross", "Gross"), money("discount", "Discount"), money("net", "Net sales"), money("tip", "Tips"), ...payModes] },
  { key: "outlet-item", group: "restaurant", scope: "outlet", title: "Outlet-Item Wise Report (Row)", description: "Item sales of every sub-outlet, one row per sub-outlet and item.",
    columns: [text("subOutlet", "Sub-outlet"), text("item", "Item"), text("category", "Category"), qty("qty", "Qty"), money("amount", "Amount")] },
  { key: "outlet-category", group: "restaurant", scope: "outlet", title: "Outlet-Category Wise Report", description: "Category sales of every sub-outlet.",
    columns: [text("subOutlet", "Sub-outlet"), text("category", "Category"), qty("qty", "Qty"), money("amount", "Amount")] },
  { key: "daily-sales", group: "restaurant", scope: "subOutlet", title: "Day Wise Sales Report", description: "One row per day: bills, discount, net sales and how it was paid.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("bills", "Bills"), money("gross", "Gross"), money("discount", "Discount"), money("net", "Net sales"), money("tip", "Tips"), ...payModes] },

  { key: "orders", group: "order", scope: "subOutlet", title: "Order Report (Bill Wise)", description: "Every bill with its type, table, customer, amounts and status.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("billNo", "Bill no"), text("type", "Type"), text("table", "Table"), text("customer", "Customer"), text("takenBy", "Taken by"), int("items", "Items"), money("gross", "Gross"), money("discount", "Discount"), money("net", "Net"), money("tip", "Tip"), text("paidBy", "Paid by"), text("status", "Status")] },
  { key: "order-type", group: "order", scope: "subOutlet", title: "Order Type Summary", description: "Dine in, pick up and delivery compared.",
    columns: [text("type", "Order type"), int("bills", "Bills"), money("net", "Net sales"), money("average", "Average bill")] },
  { key: "payment-mode", group: "order", scope: "subOutlet", title: "Payment Mode Summary", description: "How much came in by cash, UPI, card and other (tips included).",
    columns: [text("mode", "Payment mode"), int("bills", "Bills"), money("amount", "Amount")] },
  { key: "table-wise", group: "order", scope: "subOutlet", title: "Table Wise Report", description: "Dine-in bills and sales of each table.",
    columns: [text("area", "Area"), text("table", "Table"), int("bills", "Bills"), int("persons", "Persons"), money("net", "Net sales")] },
  { key: "hourly", group: "order", scope: "subOutlet", title: "Hourly Sales Report", description: "Bills and sales by the hour they were settled.",
    columns: [text("hour", "Hour"), int("bills", "Bills"), money("net", "Net sales")] },
  { key: "staff", group: "order", scope: "subOutlet", title: "Employee Summary", description: "Bills and sales by the person who took the order.",
    columns: [text("name", "Taken by"), int("bills", "Bills"), money("net", "Net sales"), money("discount", "Discount given")] },
  { key: "cancelled-orders", group: "order", scope: "subOutlet", title: "Cancelled Order Report", description: "Cancelled orders with the reason and who cancelled them.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("billNo", "Bill no"), text("type", "Type"), text("table", "Table"), money("amount", "Amount"), text("reason", "Reason"), text("cancelledBy", "Cancelled by"), { key: "cancelledAt", label: "Cancelled at", type: "datetime" }] },

  { key: "items", group: "item", scope: "subOutlet", title: "Item Wise Sales Report", description: "Quantity and amount sold of each item.",
    columns: [text("item", "Item"), text("category", "Category"), qty("qty", "Qty"), money("amount", "Amount")] },
  { key: "cancelled-items", group: "item", scope: "subOutlet", title: "Cancelled Item Report", description: "Items removed from an order after the KOT was sent.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("billNo", "Bill no"), text("item", "Item"), qty("qty", "Qty"), money("amount", "Amount"), int("kotNo", "KOT"), text("takenBy", "Taken by")] },
  { key: "unsold-items", group: "item", scope: "subOutlet", title: "Unsold Item Report", description: "Menu items that did not sell in this period.",
    columns: [text("item", "Item"), text("category", "Category"), money("price", "Price"), text("status", "Status")] },

  { key: "categories", group: "category", scope: "subOutlet", title: "Category Wise Sales Report", description: "Quantity and amount sold in each category.",
    columns: [text("category", "Category"), int("items", "Different items"), qty("qty", "Qty"), money("amount", "Amount")] },
  { key: "category-daily", group: "category", scope: "subOutlet", title: "Category Day Wise Report", description: "Each category's sales, day by day.",
    columns: [{ key: "date", label: "Date", type: "date" }, text("category", "Category"), qty("qty", "Qty"), money("amount", "Amount")] },

  { key: "customers", group: "customer", scope: "subOutlet", title: "Customer Summary", description: "Each customer's bills, spend and last visit.",
    columns: [text("customer", "Customer"), text("phone", "Phone"), int("bills", "Bills"), money("net", "Spent"), { key: "lastVisit", label: "Last visit", type: "date" }] },
  { key: "customer-orders", group: "customer", scope: "subOutlet", title: "Customer Order Report", description: "Every bill that has a customer name or phone.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("billNo", "Bill no"), text("customer", "Customer"), text("phone", "Phone"), text("type", "Type"), money("net", "Net")] },

  { key: "discounts", group: "discount", scope: "subOutlet", title: "Discount Report (Bill Wise)", description: "Every bill that carried a discount.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("billNo", "Bill no"), text("type", "Type"), money("gross", "Gross"), money("discount", "Discount"), money("net", "Net"), text("settledBy", "Settled by")] },
  { key: "discount-daily", group: "discount", scope: "subOutlet", title: "Discount Day Wise Summary", description: "Discounted bills and total discount for each day.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("bills", "Discounted bills"), money("gross", "Gross"), money("discount", "Discount")] },

  { key: "tips", group: "other", scope: "subOutlet", title: "Tip Report", description: "Tips collected, bill by bill.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("billNo", "Bill no"), text("type", "Type"), money("net", "Bill"), money("tip", "Tip"), text("takenBy", "Taken by")] },
  { key: "kots", group: "other", scope: "subOutlet", title: "KOT Summary", description: "Orders and KOTs sent each day.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("orders", "Orders"), int("kots", "KOTs"), int("items", "Items sent")] },
  { key: "covers", group: "other", scope: "subOutlet", title: "Guest (Persons) Report", description: "Dine-in guests each day and the average spend per person.",
    columns: [{ key: "date", label: "Date", type: "date" }, int("bills", "Dine-in bills"), int("persons", "Persons"), money("net", "Net sales"), money("perPerson", "Per person")] },
];

export const findReport = (key: string) => REPORTS.find((r) => r.key === key);
