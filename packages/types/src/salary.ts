export type RequestKind = "SALARY_SET" | "ADVANCE_ADD" | "ADVANCE_EDIT" | "ADVANCE_DELETE" | "SALARY_PAY";
/** What happened to a change: done now, or waiting for the accountant. */
export type Outcome = "applied" | "requested";

export type AdvanceEntry = { id: string; amount: string; paidOn: string; paymentMethod: string; note: string | null; createdByName: string; createdAt: string; /** An owner's edit or removal waiting for the accountant. */ pending: { kind: "ADVANCE_EDIT" | "ADVANCE_DELETE"; requestedByName: string } | null };

export type SalaryRequestRow = {
  id: string;
  kind: RequestKind;
  status: "PENDING" | "APPROVED" | "REJECTED";
  userId: string;
  staffName: string;
  month: string | null;
  payload: Record<string, unknown>;
  snapshot: Record<string, unknown>;
  requestedByName: string;
  requestedAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
};

export type SalaryRow = {
  userId: string;
  name: string;
  role: string;
  /** Current monthly salary on the staff member's record. */
  monthlySalary: string | null;
  /** Salary due for the month: frozen at settlement, otherwise the current monthly salary. */
  amountDue: string | null;
  status: "PAID" | "UNPAID";
  settledAmount: string | null;
  reason: string | null;
  paymentMethod: string | null;
  paidOn: string | null;
  /** Advances handed over against this month so far. */
  advance: string;
  /** Salary still to pay: the salary minus what has been paid (advances while unpaid, the settled total once paid). Null until a salary is set. */
  balance: string | null;
  advances: AdvanceEntry[];
  /** A salary change the owner proposed that the accountant has not approved yet. */
  pendingSalary: { amount: string; requestedByName: string } | null;
  /** A "mark paid" for this month waiting for the accountant. */
  pendingPay: { total: string; requestedByName: string } | null;
};

export type SalarySummary = {
  month: string;
  totalDue: string;
  paidAmount: string;
  paidCount: number;
  unpaidCount: number;
  unpaidAmount: string;
  /** Paid with a different amount than due. */
  shortCount: number;
  noSalaryCount: number;
};

/** "2026-12" -> "2026-12-01". */
/** Owners and accountants run payroll, so they are not on it. */

export function summarize(month: string, rows: SalaryRow[]): SalarySummary {
  const paid = rows.filter((r) => r.status === "PAID");
  const unpaid = rows.filter((r) => r.status === "UNPAID" && Number(r.amountDue) > 0);
  const sum = (list: { v: string | null }[]) => list.reduce((s, r) => s + Number(r.v ?? 0), 0);
  // Money already handed over counts as paid: settled totals for paid months, advances for the rest.
  return {
    month,
    totalDue: sum(rows.map((r) => ({ v: r.amountDue }))).toFixed(2),
    paidAmount: (sum(paid.map((r) => ({ v: r.settledAmount }))) + sum(rows.filter((r) => r.status === "UNPAID").map((r) => ({ v: r.advance })))).toFixed(2),
    paidCount: paid.length,
    unpaidCount: unpaid.length,
    unpaidAmount: sum(unpaid.map((r) => ({ v: r.balance }))).toFixed(2),
    shortCount: paid.filter((r) => Number(r.settledAmount) !== Number(r.amountDue)).length,
    noSalaryCount: rows.filter((r) => r.status === "UNPAID" && !(Number(r.monthlySalary) > 0)).length,
  };
}
