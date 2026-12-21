"use client";

import { FormInput, FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { BadgeIndianRupee, Check, HandCoins, Loader2, Pencil, Trash2, Undo2 } from "lucide-react";
import { Fragment, useEffect, useState, useTransition } from "react";

import { addAdvanceAction, deleteAdvanceAction, editAdvanceAction, markSalaryUnpaidAction, setMonthlySalaryAction, settleSalaryAction } from "@/features/payroll/api";
import { initialActionState } from "@/shared/api/action-state";
import { DataTable, Td, Th } from "@/shared/ui/page-parts";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { useConfirm } from "@ui/confirm-dialog";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatDate, formatINR } from "@core/lib/format";
import { cn } from "@ui/utils";
import { roleLabel } from "@outlett/auth/permissions";
import { useFormAction } from "@ui/use-form-action";
import type { AdvanceEntry, SalaryRow } from "@outlett/types/salary";
import { paymentMethodLabels, paymentMethods } from "@outlett/validators/salaries";

import { selectClass, Status } from "@/shared/ui/form-parts";
import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import { SalaryLogsButton } from "@/features/payroll/salary-logs";
import type { Page } from "@core/lib/list-params";

function MoneyInput({ name, value, onChange, label }: { name: string; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
      <Input name={name} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" placeholder="0.00" aria-label={label} className="pl-6" required />
    </div>
  );
}

function SalaryEditor({ outletSlug, row, needsApproval, onDone }: { outletSlug: string; row: SalaryRow; needsApproval: boolean; onDone: () => void }) {
  const { state, pending, onSubmit } = useFormAction(setMonthlySalaryAction.bind(null, outletSlug, row.userId), initialActionState);
  const [value, setValue] = useState(row.monthlySalary ?? "");
  useEffect(() => {
    if (state.ok && state.at) onDone();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per successful save
  return (
    <Form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
      <div className="w-40"><MoneyInput name="monthlySalary" value={value} onChange={setValue} label="Monthly salary" /></div>
      <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{needsApproval ? "Send for approval" : "Save"}</Button>
      <Button size="sm" type="button" variant="ghost" onClick={onDone}>Cancel</Button>
      {needsApproval && <p className="w-full text-xs text-muted-foreground">The accountant has to approve this before the salary changes.</p>}
      {state.message && <div className="w-full"><Status state={state} /></div>}
    </Form>
  );
}

function SettleForm({ outletSlug, row, month, today, needsApproval, onDone }: { outletSlug: string; row: SalaryRow; month: string; today: string; needsApproval: boolean; onDone: () => void }) {
  const { state, pending, onSubmit } = useFormAction(settleSalaryAction.bind(null, outletSlug, row.userId), initialActionState);
  const due = row.amountDue ?? "";
  // The amount is the final payment now; advances already paid count toward the month's total.
  const advance = Number(row.advance);
  const toPay = row.balance ?? due;
  const [amount, setAmount] = useState(toPay);
  const differs = amount.trim() !== "" && Math.abs(Number(amount) + advance - Number(due)) > 0.004;
  // Close the form after the render commits; updating the parent row during render is not allowed.
  useEffect(() => {
    if (state.ok && state.at) onDone();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per successful save
  return (
    <Form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <FormInput type="hidden" name="month" value={month} />
      <label className="text-sm font-medium">
        Final payment now
        <div className="mt-1.5"><MoneyInput name="settledAmount" value={amount} onChange={setAmount} label="Final payment now" /></div>
        <span className="mt-1 block text-xs font-normal text-muted-foreground">Salary {formatINR(due, true)}{advance > 0 ? ` − advances ${formatINR(advance, true)}` : ""} = balance {formatINR(toPay, true)}</span>
      </label>
      <label className="text-sm font-medium">
        Paid by
        <FormSelect name="paymentMethod" className={selectClass} defaultValue="" required>
          <option value="" disabled>Choose…</option>
          {paymentMethods.map((m) => <option key={m} value={m}>{paymentMethodLabels[m]}</option>)}
        </FormSelect>
      </label>
      <label className="text-sm font-medium">
        Paid on
        <Input className="mt-1.5" name="paidOn" type="date" defaultValue={today} max={today} required />
      </label>
      <label className="text-sm font-medium sm:col-span-2">
        Reason {differs ? <span className="font-normal text-red-600">(required: total paid is not the exact salary)</span> : <span className="font-normal text-muted-foreground">(only if not exact)</span>}
        <Input className="mt-1.5" name="reason" placeholder={differs ? "e.g. 2 days unpaid leave" : "Optional"} required={differs} />
      </label>
      <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-5">
        <Button type="submit" size="sm" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Check />}{needsApproval ? "Send for approval" : "Mark as paid"}</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        {state.message && !state.ok && <div className="flex-1"><Status state={state} /></div>}
      </div>
    </Form>
  );
}

function AdvanceEditForm({ outletSlug, advance, today, needsApproval, onSaved, onCancel }: { outletSlug: string; advance: AdvanceEntry; today: string; needsApproval: boolean; onSaved: () => void; onCancel: () => void }) {
  const { state, pending, onSubmit } = useFormAction(editAdvanceAction.bind(null, outletSlug, advance.id), initialActionState);
  useEffect(() => {
    if (state.ok && state.at) onSaved();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per successful save
  return (
    <Form onSubmit={onSubmit} className="grid gap-3 border-t bg-muted/30 px-3 py-3 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-sm font-medium">Amount
        <div className="relative mt-1.5"><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span><Input name="amount" inputMode="decimal" defaultValue={advance.amount} className="pl-6" required /></div>
      </label>
      <label className="text-sm font-medium">Paid by
        <FormSelect name="paymentMethod" className={selectClass} defaultValue={advance.paymentMethod} required>{paymentMethods.map((m) => <option key={m} value={m}>{paymentMethodLabels[m]}</option>)}</FormSelect>
      </label>
      <label className="text-sm font-medium">Paid on<Input className="mt-1.5" name="paidOn" type="date" defaultValue={advance.paidOn} max={today} required /></label>
      <label className="text-sm font-medium sm:col-span-2">Note <span className="font-normal text-muted-foreground">(optional)</span><Input className="mt-1.5" name="note" maxLength={300} defaultValue={advance.note ?? ""} /></label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{needsApproval ? "Send edit for approval" : "Save changes"}</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        {needsApproval && <span className="text-xs text-muted-foreground">The accountant has to approve this before it changes.</span>}
        {state.message && !state.ok && <div className="flex-1"><Status state={state} /></div>}
      </div>
    </Form>
  );
}

function AdvancePanel({ outletSlug, row, month, today, canWrite, needsApproval, onDone }: { outletSlug: string; row: SalaryRow; month: string; today: string; canWrite: boolean; needsApproval: boolean; onDone: () => void }) {
  const { state, pending, onSubmit } = useFormAction(addAdvanceAction.bind(null, outletSlug, row.userId), initialActionState);
  const [removing, start] = useTransition();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const confirm = useConfirm();
  const paid = row.status === "PAID";
  const balance = Number(row.balance ?? 0);
  const canAdd = canWrite && !paid && Number(row.amountDue) > 0 && balance > 0;

  useEffect(() => {
    if (state.ok && state.at) onDone();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per successful save

  async function remove(id: string, amount: string) {
    const ok = await confirm({
      title: needsApproval ? `Ask to remove the ${formatINR(amount, true)} advance?` : `Remove the ${formatINR(amount, true)} advance?`,
      description: needsApproval ? "The accountant has to approve before it is removed. Until then it still counts." : "Use this only for an entry made by mistake. The balance goes back up.",
      actionLabel: needsApproval ? "Send for approval" : "Remove",
      destructive: !needsApproval,
    });
    if (ok) start(async () => {
      const result = await deleteAdvanceAction(outletSlug, id);
      if (result.ok) { notify(result.message || "Advance removed."); onDone(); }
      else setError(result.message);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">Advances for {row.name}</p>
        <p className="text-sm text-muted-foreground">Salary {formatINR(row.amountDue, true)} · advances {formatINR(row.advance, true)} · <span className="font-medium text-foreground">balance {formatINR(row.balance, true)}</span></p>
      </div>
      {row.advances.length === 0 ? <p className="text-sm text-muted-foreground">No advances logged for this month.</p> : (
        <ul className="divide-y rounded-lg border bg-background">
          {row.advances.map((a) => (
            <li key={a.id}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
                <span className="w-28 text-muted-foreground">{formatDate(a.paidOn)}</span>
                <span className="w-24 font-medium tabular-nums">{formatINR(a.amount, true)}</span>
                <span className="w-28 text-muted-foreground">{paymentMethodLabels[a.paymentMethod as keyof typeof paymentMethodLabels] ?? a.paymentMethod}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{a.note ?? ""}</span>
                <span className="text-xs text-muted-foreground">by {a.createdByName}</span>
                {a.pending && <Badge variant="warning" title={`Requested by ${a.pending.requestedByName}`}>{a.pending.kind === "ADVANCE_DELETE" ? "Removal" : "Edit"} awaiting approval</Badge>}
                {canWrite && !paid && !a.pending && (
                  <span className="flex gap-2">
                    <IconAction label={editing === a.id ? "Close editor" : "Edit advance"} icon={Pencil} active={editing === a.id} className="size-7" disabled={removing} onClick={() => setEditing(editing === a.id ? null : a.id)} />
                    <IconAction label="Remove advance" icon={Trash2} tone="danger" className="size-7" pending={removing} onClick={() => remove(a.id, a.amount)} />
                  </span>
                )}
              </div>
              {editing === a.id && <AdvanceEditForm outletSlug={outletSlug} advance={a} today={today} needsApproval={needsApproval} onSaved={onDone} onCancel={() => setEditing(null)} />}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {canAdd && (
        <Form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FormInput type="hidden" name="month" value={month} />
          <label className="text-sm font-medium">Advance amount
            <div className="relative mt-1.5"><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span><Input name="amount" inputMode="decimal" placeholder="0.00" className="pl-6" required /></div>
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Up to {formatINR(balance, true)}</span>
          </label>
          <label className="text-sm font-medium">Paid by
            <FormSelect name="paymentMethod" className={selectClass} defaultValue="" required><option value="" disabled>Choose…</option>{paymentMethods.map((m) => <option key={m} value={m}>{paymentMethodLabels[m]}</option>)}</FormSelect>
          </label>
          <label className="text-sm font-medium">Paid on<Input className="mt-1.5" name="paidOn" type="date" defaultValue={today} max={today} required /></label>
          <label className="text-sm font-medium sm:col-span-2">Note <span className="font-normal text-muted-foreground">(optional)</span><Input className="mt-1.5" name="note" maxLength={300} placeholder="e.g. festival advance" /></label>
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-5">
            <Button type="submit" size="sm" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <HandCoins />}{needsApproval ? "Send for approval" : "Log advance"}</Button>
            <Button size="sm" type="button" variant="ghost" onClick={onDone}>Close</Button>
            {state.message && <div className="flex-1"><Status state={state} /></div>}
          </div>
        </Form>
      )}
      {!canAdd && <Button size="sm" type="button" variant="ghost" onClick={onDone}>Close</Button>}
    </div>
  );
}

function SalaryLine({ outletSlug, row, month, today, canWrite, canSetSalary, needsApproval }: { outletSlug: string; row: SalaryRow; month: string; today: string; canWrite: boolean; canSetSalary: boolean; needsApproval: boolean }) {
  const [mode, setMode] = useState<"view" | "rate" | "settle" | "advance">("view");
  const [pending, start] = useTransition();
  const confirm = useConfirm();
  const paid = row.status === "PAID";
  const hasSalary = Number(row.amountDue) > 0;

  async function undo() {
    const ok = await confirm({ title: `Mark ${row.name}'s salary as unpaid?`, description: "The settled amount and reason for this month will be cleared.", actionLabel: "Mark unpaid" });
    if (ok) start(async () => { const r = await markSalaryUnpaidAction(outletSlug, row.userId, month); notify(r.message || (r.ok ? "Marked unpaid." : "Could not mark it unpaid."), r.ok ? "success" : "error"); });
  }

  return (
    <Fragment>
      <tr className="group">
        <Td className="font-medium">{row.name}</Td>
        <Td className="text-muted-foreground">{roleLabel(row.role)}</Td>
        <Td className="text-right tabular-nums">
          {row.amountDue ? formatINR(row.amountDue, true) : <span className="text-muted-foreground">Not set</span>}
          {row.pendingSalary && !paid && <Badge variant="warning" className="ml-2" title={`Requested by ${row.pendingSalary.requestedByName}`}>{formatINR(row.pendingSalary.amount, true)} awaiting approval</Badge>}
        </Td>
        <Td className="text-right tabular-nums">{Number(row.advance) > 0 ? formatINR(row.advance, true) : <span className="text-muted-foreground">—</span>}</Td>
        <Td className={cn("text-right font-medium tabular-nums", row.balance !== null && Number(row.balance) > 0 && !paid && "text-amber-700")}>{row.balance !== null ? formatINR(row.balance, true) : <span className="font-normal text-muted-foreground">—</span>}</Td>
        <Td>{!paid && row.pendingPay ? <Badge variant="warning" title={`Requested by ${row.pendingPay.requestedByName}`}>Payment awaiting approval</Badge> : <Badge variant={paid ? "success" : "secondary"}>{paid ? "Paid" : "Unpaid"}</Badge>}</Td>
        <Td className="text-right tabular-nums">{paid ? formatINR(row.settledAmount, true) : "—"}</Td>
        <Td className="max-w-64 text-sm">
          {paid ? (
            <>
              <span className="block text-xs text-muted-foreground">{formatDate(row.paidOn)}{row.paymentMethod ? ` · ${paymentMethodLabels[row.paymentMethod as keyof typeof paymentMethodLabels] ?? row.paymentMethod}` : ""}</span>
              {row.reason ? <span className="block">{row.reason}</span> : null}
            </>
          ) : "—"}
        </Td>
        <Td className="text-right">
          <div className="flex items-center justify-end gap-2">
          {canSetSalary && !paid && !row.pendingSalary && (
            <IconAction label="Edit monthly salary" icon={Pencil} active={mode === "rate"} onClick={() => setMode(mode === "rate" ? "view" : "rate")} />
          )}
          <SalaryLogsButton outletSlug={outletSlug} userId={row.userId} name={row.name} />
          {(canWrite || row.advances.length > 0) && <IconAction label={row.advances.length > 0 ? `Advances (${row.advances.length})` : "Add advance"} icon={HandCoins} badge={row.advances.length} active={mode === "advance"} disabled={!hasSalary} disabledReason="A monthly salary needs to be set (and approved) first" onClick={() => setMode(mode === "advance" ? "view" : "advance")} />}
          {canWrite && (paid ? (
            <IconAction label="Undo payment" icon={Undo2} tone="warning" pending={pending} onClick={undo} />
          ) : (
            <IconAction label="Mark paid" icon={BadgeIndianRupee} tone="success" active={mode === "settle"} disabled={!hasSalary || !!row.pendingPay} disabledReason={row.pendingPay ? "A payment for this month is waiting for the accountant" : "A monthly salary needs to be set (and approved) first"} onClick={() => setMode(mode === "settle" ? "view" : "settle")} />
          ))}
          </div>
        </Td>
      </tr>
      {mode !== "view" && (
        <tr className="bg-muted/30">
          <Td colSpan={9}>
            {mode === "rate"
              ? <SalaryEditor outletSlug={outletSlug} row={row} needsApproval={needsApproval} onDone={() => setMode("view")} />
              : mode === "advance"
              ? <AdvancePanel outletSlug={outletSlug} row={row} month={month} today={today} canWrite={canWrite} needsApproval={needsApproval} onDone={() => setMode("view")} />
              : <SettleForm outletSlug={outletSlug} row={row} month={month} today={today} needsApproval={needsApproval} onDone={() => setMode("view")} />}
          </Td>
        </tr>
      )}
    </Fragment>
  );
}

export function SalaryTable({ outletSlug, rows, list, pageMeta, month, today, canWrite, canSetSalary, needsApproval }: { outletSlug: string; rows: SalaryRow[]; list: ListCtx; pageMeta: Page<unknown>; month: string; today: string; canWrite: boolean; canSetSalary: boolean; needsApproval: boolean }) {
  return (
    <>
    <ListToolbar list={list} placeholder="Search staff or role" chips={[{ key: "status", options: [{ value: "", label: "All" }, { value: "paid", label: "Paid" }, { value: "unpaid", label: "Unpaid" }] }]} />
    <DataTable>
      <thead><tr><SortTh list={list} column="name">Name</SortTh><Th>Role</Th><SortTh list={list} column="salary" className="text-right">Total salary</SortTh><SortTh list={list} column="advance" className="text-right">Advance</SortTh><SortTh list={list} column="balance" className="text-right">Balance</SortTh><Th>Status</Th><Th className="text-right">Total paid</Th><Th>Paid on / reason</Th><Th className="text-right">Actions</Th></tr></thead>
      <tbody>{rows.length === 0 && <tr><Td colSpan={9} className="py-10 text-center text-muted-foreground">No staff match.</Td></tr>}{rows.map((r) => <SalaryLine key={r.userId} outletSlug={outletSlug} row={r} month={month} today={today} canWrite={canWrite} canSetSalary={canSetSalary} needsApproval={needsApproval} />)}</tbody>
    </DataTable>
    <Pagination list={list} page={pageMeta} noun="staff" />
    </>
  );
}
