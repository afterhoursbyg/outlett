"use client";

import { LoadingRows } from "@ui/skeleton";

import { History } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { loadMySalaryLogsAction, loadSalaryLogsAction } from "@/app/outlet/[outletSlug]/salaries/actions";
import { Badge } from "@ui/badge";
import { IconAction } from "@ui/icon-action";
import { formatDate, formatDateTime, formatINR } from "@core/lib/format";
import type { getStaffSalaryHistory } from "@outlett/services/salaries";
import { paymentMethodLabels } from "@outlett/validators/salaries";

import { SalaryRequestSummary } from "@/components/salaries/salary-requests";
import { SidePanel } from "@/components/shared/side-panel";

const labels: Record<string, string> = {
  "salary.rate_set": "Monthly salary updated",
  "salary.paid": "Salary marked paid",
  "salary.unpaid": "Salary marked unpaid",
  "salary.advance_added": "Advance logged",
  "salary.advance_edited": "Advance edited",
  "salary.advance_removed": "Advance removed",
};

type StaffHistory = NonNullable<Awaited<ReturnType<typeof getStaffSalaryHistory>>>;
type HistoryData = Omit<StaffHistory, "decisions"> & Partial<Pick<StaffHistory, "decisions">>;
type Update = HistoryData["updates"][number];

function values(value: unknown) {
  return (value ?? {}) as Partial<Record<"monthlySalary" | "month" | "settledAmount" | "amount" | "paymentMethod" | "paidOn" | "note" | "reason", string | null>>;
}

function updateDetails(update: Update) {
  const before = values(update.before);
  const after = values(update.after);
  if (update.action === "salary.rate_set") {
    return before.monthlySalary
      ? `${formatINR(before.monthlySalary, true)} → ${formatINR(after.monthlySalary, true)}`
      : formatINR(after.monthlySalary, true);
  }
  const entry = update.action === "salary.advance_removed" ? before : after;
  const method = entry.paymentMethod ? paymentMethodLabels[entry.paymentMethod as keyof typeof paymentMethodLabels] ?? entry.paymentMethod : null;
  const amount = entry.amount ?? entry.settledAmount;
  const details = [amount && formatINR(amount, true), method, entry.paidOn && formatDate(entry.paidOn), entry.note ?? entry.reason].filter(Boolean).join(" · ");
  if (update.action === "salary.advance_edited") {
    const oldMethod = before.paymentMethod ? paymentMethodLabels[before.paymentMethod as keyof typeof paymentMethodLabels] ?? before.paymentMethod : null;
    const previous = [before.amount && formatINR(before.amount, true), oldMethod, before.paidOn && formatDate(before.paidOn), before.note].filter(Boolean).join(" · ");
    return `${previous} → ${details}`;
  }
  return [entry.month?.slice(0, 7), details].filter(Boolean).join(" · ");
}

type LoadResult = { ok: true; history: HistoryData } | { ok: false; message: string };

function SalaryLogsBody({ load, emptyText = "No salary updates recorded yet." }: { load: () => Promise<LoadResult>; emptyText?: string }) {
  const [history, setHistory] = useState<HistoryData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    load().then((result) => {
      if (!live) return;
      if (result.ok) setHistory(result.history);
      else setError(result.message);
    }).catch(() => { if (live) setError("Could not load salary logs."); });
    return () => { live = false; };
  }, [load]);

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!history) return <LoadingRows label="Loading salary history" count={4} leading />;
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold">Salary updates</h3>
        {history.updates.length === 0 ? <p className="text-sm text-muted-foreground">{emptyText}</p> : (
          <ol className="space-y-4">
            {history.updates.map((update) => (
              <li key={update.id} className="relative min-w-0 border-l-2 pl-4 text-sm">
                <span className="absolute -left-[7px] top-1 size-3 rounded-full border-2 border-background bg-amber-500" />
                <p className="font-medium">{labels[update.action]}</p>
                <p className="break-words">{updateDetails(update)}</p>
                <p className="text-xs text-muted-foreground">{update.actor} · {formatDateTime(update.at)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
      {!!history.decisions?.length && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Approval decisions</h3>
          <ol className="space-y-4">
            {history.decisions.map((request) => {
              const approved = request.status === "APPROVED";
              return (
                <li key={request.id} className="flex min-w-0 flex-col gap-2 rounded-lg border bg-muted/30 p-3 text-sm sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 break-words">
                    <p><SalaryRequestSummary r={request} /></p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Requested by {request.requestedByName} · {approved ? "Approved" : "Rejected"} by {request.decidedByName ?? "—"} · {formatDateTime(request.decidedAt)}
                      {request.decisionNote && <> · “{request.decisionNote}”</>}
                    </p>
                  </div>
                  <Badge variant={approved ? "success" : "destructive"} className="self-start">{approved ? "Approved" : "Rejected"}</Badge>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

export function SalaryLogsButton({ outletSlug, userId, name }: { outletSlug: string; userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const load = useCallback(() => loadSalaryLogsAction(outletSlug, userId), [outletSlug, userId]);
  return (
    <>
      <IconAction label={`Salary logs for ${name}`} icon={History} aria-haspopup="dialog" onClick={() => setOpen(true)} />
      <SidePanel open={open} onClose={() => setOpen(false)} title="Salary logs" subtitle={name}>
        <SalaryLogsBody load={load} />
      </SidePanel>
    </>
  );
}

/** Salary tab: recorded payments, reversals and advances for one month. */
export function MySalaryLogsButton({ outletSlug, month, label }: { outletSlug: string; month: string; label: string }) {
  const [open, setOpen] = useState(false);
  const load = useCallback(() => loadMySalaryLogsAction(outletSlug, month), [outletSlug, month]);
  return (
    <>
      <IconAction label="Logs" icon={History} active={open} aria-haspopup="dialog" onClick={() => setOpen(true)} />
      <SidePanel open={open} onClose={() => setOpen(false)} title="Salary logs" subtitle={label}>
        <SalaryLogsBody load={load} emptyText="Nothing recorded for this month yet." />
      </SidePanel>
    </>
  );
}
