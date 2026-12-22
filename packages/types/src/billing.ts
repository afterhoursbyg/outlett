import type { DineInRequest } from "./menu";
import type { MenuDetails } from "./menu";

export type OrderType = "DINE_IN" | "TAKEAWAY" | "DELIVERY";

export type OrderStatus = "OPEN" | "BILLED" | "SETTLED" | "CANCELLED";

export type BillingMenu = {
  categories: { id: string; name: string }[];
  items: { id: string; name: string; price: string | null; /** Percent added on top of the price. */ taxPercent: string; shortCode: string | null; categoryId: string | null; details: MenuDetails }[];
};

export type RunningOrder = { id: string; orderNo: number; type: OrderType; status: "OPEN" | "BILLED"; total: string; items: number; createdAt: string; /** Minutes since the order was opened. */ minutes: number; customerName: string | null; tableId: string | null };

export type FloorTable = { id: string; area: string; name: string; order: RunningOrder | null; dineIn?: { expiresAt: number | null; pending: DineInRequest | null } };

export type TableRow = { id: string; area: string; name: string; active: boolean };

export type OrderLine = { id: string; name: string; price: string; taxPercent: string; qty: number; note: string | null; kotNo: number; cancelled: boolean; amount: string; /** When the line was sent to the kitchen. */ createdAt: string };

export type OrderDetail = {
  id: string; orderNo: number; businessDate: string; type: OrderType; status: OrderStatus;
  tableId: string | null; tableName: string | null; area: string | null;
  customerName: string | null; customerPhone: string | null; persons: number | null; note: string | null; kotCount: number;
  subtotal: string; discount: string; packingCharge: string; tax: string; roundOff: string; /** Paid on top of `total`. */ tip: string; /** subtotal − discount + packing charge + tax, rounded to the rupee. */ total: string; cash: string; upi: string; card: string; other: string;
  cancelReason: string | null; createdAt: string; createdByName: string; billedAt: string | null; settledAt: string | null;
  items: OrderLine[];
};

export type OrderRow = {
  id: string; orderNo: number; type: OrderType; status: Exclude<OrderStatus, "OPEN">; tableName: string | null; area: string | null;
  customerName: string | null; customerPhone: string | null; subtotal: string; tax: string; discount: string; total: string;
  cash: string; upi: string; card: string; other: string; /** Indian time, "2026-12-07 21:50:39". */ createdAt: string;
};

export type OrderLog = { id: string; at: string; actor: string; title: string; tone: "created" | "edited" | "status" | "deleted"; reason: string | null; changes: { label: string; from?: string; to?: string }[] };

export type BillRow = {
  id: string; orderNo: number; businessDate: string; type: OrderType; status: OrderStatus; tableName: string | null; customerName: string | null;
  items: number; subtotal: string; discount: string; total: string; cash: string; upi: string; card: string; other: string;
  createdAt: string; settledAt: string | null; createdByName: string;
};

export type DashboardOrderRow = BillRow & { tax: string; lines: { name: string; qty: string }[] };

export type SalesDateRange = { from: string; to: string };
export type SalesSummary = { range: SalesDateRange; bills: BillRow[]; settled: number; running: number; cancelled: number; sales: string; discount: string; cash: string; upi: string; card: string; other: string };

export type LiveOrder = { id: string; orderNo: number; type: OrderType; status: "OPEN" | "BILLED"; tableName: string | null; customerName: string | null; minutes: number; total: string; takenBy: string; lines: { name: string; qty: number; kotNo: number; note: string | null }[] };

export type ReportRow = { name: string; qty: number; amount: string };

export type DayReports = { date: string; items: (ReportRow & { category: string })[]; categories: ReportRow[]; staff: { name: string; orders: number; amount: string }[]; types: { type: OrderType; orders: number; amount: string }[] };

export type AvailabilityItem = { id: string; name: string; price: string | null; category: string | null; active: boolean };
