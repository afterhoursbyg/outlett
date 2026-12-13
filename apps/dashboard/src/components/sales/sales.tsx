"use client";

import { Check, Clock, Loader2, X } from "lucide-react";
import { useState, useTransition } from "react";

import { initialActionState } from "@/app/outlet/[outletSlug]/inventory/action-state";
import { decideSaleRequestAction, saveSaleAction } from "@/app/outlet/[outletSlug]/sales/actions";
import { Button } from "@ui/button";
import { useConfirm } from "@ui/confirm-dialog";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatDate, formatINR } from "@core/lib/format";
import { useFormAction } from "@ui/use-form-action";
import { paymentFields, paymentLabels } from "@outlett/validators/sales";

import { labelClass, Status } from "@/components/shared/form-parts";

type Figures = { cash: string; upi: string; card: string; other: string; note: string | null };
/** Saved days the form knows about, so picking one shows its figures and switches to "request change". */
export type SavedSale = Figures & { pending: boolean };

const blank: Figures = { cash: "", upi: "", card: "", other: "", note: "" };
const trim = (v: string) => (Number(v) ? String(Number(v)) : "");
const fromSaved = (s?: SavedSale): Figures => (s ? { cash: trim(s.cash), upi: trim(s.upi), card: trim(s.card), other: trim(s.other), note: s.note ?? "" } : blank);

/** Enter the day's sale by payment method. A saved day can only be changed through the accountant's approval. */
export function SaleForm({ outletSlug, today, saved }: { outletSlug: string; today: string; saved: Record<string, SavedSale> }) {
  const { state, pending, onSubmit, formKey } = useFormAction(saveSaleAction.bind(null, outletSlug), initialActionState);
  const [date, setDate] = useState(today);
  const [values, setValues] = useState<Figures>(fromSaved(saved[today]));
  const existing = saved[date];
  const totalNow = paymentFields.reduce((t, f) => t + (Number(values[f]) || 0), 0);
  const pick = (d: string) => { setDate(d); setValues(fromSaved(saved[d])); };

  return (
    <form key={formKey} onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className={labelClass}>
          Date
          <Input className="mt-1.5" name="saleDate" type="date" value={date} max={today} onChange={(e) => pick(e.target.value)} required />
        </label>
        {paymentFields.map((f) => (
          <label key={f} className={labelClass}>
            {paymentLabels[f]}
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
              <Input name={f} inputMode="decimal" placeholder="0" className="pl-6 tabular-nums" value={values[f]} onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))} disabled={existing?.pending} />
            </div>
          </label>
        ))}
        <div className="flex flex-col justify-end">
          <p className="text-xs font-medium text-muted-foreground">Total</p>
          <p className="mt-1.5 flex h-9 items-center text-lg font-semibold tabular-nums">{formatINR(totalNow, true)}</p>
        </div>
      </div>
      {existing && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Clock className="mt-0.5 size-4 shrink-0" />
          {existing.pending
            ? `A change to ${formatDate(date)} is already waiting for the accountant. It can be changed again once that is decided.`
            : `${formatDate(date)} is already saved. Saving again sends the new figures to the accountant; they apply only once approved.`}
        </p>
      )}
      <Status state={state} />
      <Button disabled={pending || existing?.pending || totalNow <= 0}>
        {pending && <Loader2 className="animate-spin" />}
        {existing ? "Request change" : "Save sale"}
      </Button>
    </form>
  );
}

/** Accountant: approve or reject a change to a saved sale. */
export function SaleRequestDecision({ outletSlug, requestId, label }: { outletSlug: string; requestId: string; label: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ask = useConfirm();
  const decide = (approve: boolean, note?: string) => start(async () => {
    const r = await decideSaleRequestAction(outletSlug, requestId, approve, note);
    setError(r.ok ? "" : r.message);
    if (r.ok) notify(r.message);
  });
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <IconAction label="Reject change" icon={X} tone="danger" disabled={pending} onClick={async () => {
          const answer = await ask({ title: `Reject the change to ${label}?`, description: "The saved figures stay as they are.", actionLabel: "Reject change", destructive: true, reason: { label: "Reason for rejecting", placeholder: "e.g. Doesn't match the cash count" } });
          if (answer?.reason) decide(false, answer.reason);
        }} />
        <IconAction label="Approve change" icon={Check} tone="success" pending={pending} onClick={async () => {
          if (await ask({ title: `Approve the change to ${label}?`, description: "The sale will show the new figures.", actionLabel: "Approve" })) decide(true);
        }} />
      </div>
      {error && <p className="max-w-64 text-right text-xs text-red-600">{error}</p>}
    </div>
  );
}
