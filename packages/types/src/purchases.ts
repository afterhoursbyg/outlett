export type DayLine = { id: string; itemId: string; itemName: string; qty: string; rate: string };

export type LogLine = { name: string; qty: string; rate: string; amount: string };

export type LogChange = { type: "added" | "removed" | "changed"; name: string; from?: LogLine; to?: LogLine };

export type PurchaseLog = {
  id: string;
  kind: "created" | "edited";
  actor: string;
  at: string;
  notes?: string;
  lines?: LogLine[];
  total?: string;
  changes?: LogChange[];
};
