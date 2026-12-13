"use client";

import { Check, Loader2, X } from "lucide-react";
import { useState, useTransition } from "react";

import { decideRequestAction } from "@/app/outlet/[outletSlug]/salaries/actions";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatDate, formatDateTime, formatINR } from "@core/lib/format";
import type { SalaryRequestRow } from "@outlett/services/salaries";
import { paymentMethodLabels } from "@outlett/validators/salaries";

const monthName = (m: string | null) => (m ? new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m.slice(0, 7)}-01T00:00:00Z`)) : "");
const method = (v: unknown) => paymentMethodLabels[v as keyof typeof paymentMethodLabels] ?? String(v ?? "");

type Advance = { amount?: string; paymentMethod?: string; paidOn?: string; note?: string | null };
const advanceText = (a: Advance) => `${formatINR(a.amount, true)} · ${method(a.paymentMethod)} · ${formatDate(a.paidOn)}${a.note ? ` · “${a.note}”` : ""}`;

/** One line of plain language describing what the request would change. */
export function SalaryRequestSummary({ r }: { r: SalaryRequestRow }) {
  if (r.kind === "SALARY_SET") {
    const from = r.snapshot.monthlySalary as string | null;
    return <>Set <b>{r.staffName}</b>&rsquo;s monthly salary to <b>{formatINR(r.payload.monthlySalary as string, true)}</b> <span className="text-muted-foreground">({from ? `now ${formatINR(from, true)}` : "not set yet"})</span></>;
  }
  if (r.kind === "SALARY_PAY") {
    const p = r.payload as { total?: string; settledAmount?: string; paymentMethod?: string; paidOn?: string; reason?: string | null };
    const s = r.snapshot as { amountDue?: string; advance?: string };
    return (
      <>
        Mark <b>{r.staffName}</b>&rsquo;s salary for {monthName(r.month)} as paid: <b>{formatINR(p.settledAmount, true)}</b> by {method(p.paymentMethod)} on {formatDate(p.paidOn)}
        <span className="mt-0.5 block text-muted-foreground">
          Salary {formatINR(s.amountDue, true)}{Number(s.advance) > 0 && ` · advances ${formatINR(s.advance, true)}`} · total paid {formatINR(p.total, true)}{p.reason ? ` · “${p.reason}”` : ""}
        </span>
      </>
    );
  }
  if (r.kind === "ADVANCE_ADD") return <>Add <b>{r.staffName}</b>&rsquo;s advance for {monthName(r.month)}: <span className="font-medium">{advanceText(r.payload as Advance)}</span></>;
  if (r.kind === "ADVANCE_DELETE") return <>Remove <b>{r.staffName}</b>&rsquo;s advance for {monthName(r.month)}: <span className="text-muted-foreground">{advanceText(r.snapshot as Advance)}</span></>;
  return (
    <>
      Edit <b>{r.staffName}</b>&rsquo;s advance for {monthName(r.month)}
      <span className="mt-0.5 block text-muted-foreground">from {advanceText(r.snapshot as Advance)}</span>
      <span className="block text-muted-foreground">to <span className="font-medium text-foreground">{advanceText(r.payload as Advance)}</span></span>
    </>
  );
}

function Pending({ outletSlug, r, canDecide }: { outletSlug: string; r: SalaryRequestRow; canDecide: boolean }) {
  const [busy, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const decide = (decision: "APPROVE" | "REJECT") => start(async () => {
    const res = await decideRequestAction(outletSlug, r.id, decision, note);
    setError(res.ok ? "" : res.message);
    if (res.ok) notify(res.message || (decision === "APPROVE" ? "Request approved." : "Request rejected."));
  });

  return (
    <li className="px-3 py-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p><SalaryRequestSummary r={r} /></p>
          <p className="mt-1 text-xs text-muted-foreground">Requested by {r.requestedByName} · {formatDateTime(r.requestedAt)}</p>
        </div>
        {canDecide ? (
          !rejecting && (
            <div className="flex shrink-0 items-center gap-2">
              <IconAction label="Reject request" icon={X} tone="danger" disabled={busy} onClick={() => setRejecting(true)} />
              <IconAction label="Approve request" icon={Check} tone="success" pending={busy} onClick={() => decide("APPROVE")} />
            </div>
          )
        ) : <Badge variant="secondary">Awaiting accountant</Badge>}
      </div>
      {rejecting && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Input className="max-w-sm flex-1" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Reason for rejecting" aria-label="Reason for rejecting" autoFocus />
          <Button size="sm" variant="destructive" disabled={busy || !note.trim()} onClick={() => decide("REJECT")}>{busy && <Loader2 className="animate-spin" />}Reject request</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setRejecting(false); setError(""); }}>Cancel</Button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </li>
  );
}

export function SalaryRequestList({ outletSlug, pending, canDecide }: { outletSlug: string; pending: SalaryRequestRow[]; canDecide: boolean }) {
  return (
    <ul className="divide-y rounded-lg border bg-background">
      {pending.map((r) => <Pending key={r.id} outletSlug={outletSlug} r={r} canDecide={canDecide} />)}
    </ul>
  );
}
