export type NotificationKind = "transfer_in" | "transfer_out" | "transfer_rejected" | "wastage_approval" | "salary_request" | "out_of_stock" | "low_stock" | "closing";

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  tone: "action" | "warning" | "critical" | "info";
  title: string;
  body: string;
  /** Path below /outlet/<slug>. */
  href: string;
  /** ISO timestamp, or a business date for stock and closing items. */
  at: string | null;
};
