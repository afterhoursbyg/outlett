const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrPrecise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const qtyFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dateTimeFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Database numerics arrive as strings; display only, never use the result for arithmetic. */
export function formatINR(value: string | number | null | undefined, precise = false) {
  const n = Number(value ?? 0);
  return (precise ? inrPrecise : inr).format(Number.isFinite(n) ? n : 0);
}

export function formatCompactINR(value: string | number | null | undefined) {
  return `₹${compact.format(Number(value ?? 0))}`;
}

export function formatQty(value: string | number | null | undefined, unit?: string) {
  const text = qtyFormat.format(Number(value ?? 0));
  return unit ? `${text} ${unit}` : text;
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T00:00:00+05:30` : value) : value;
  return dateFormat.format(date);
}

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return dateTimeFormat.format(typeof value === "string" ? new Date(value) : value);
}

/** Today's business date in Asia/Kolkata as YYYY-MM-DD. */
export function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function humanize(value: string) {
  return value.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
