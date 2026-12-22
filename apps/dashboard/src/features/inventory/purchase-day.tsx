"use client";

import { FormSelect } from "@ui/form-field";
import { LoadingRows } from "@ui/skeleton";

import { History, Loader2, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import { editPurchaseDayAction, loadPurchaseDayLinesAction, loadPurchaseDayLogsAction } from "@/features/inventory/api";
import { apiFetch } from "@outlett/api-client";
import { Button } from "@ui/button";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatDate, formatDateTime, formatINR } from "@core/lib/format";
import { cn } from "@ui/utils";
import type { PurchaseLog } from "@outlett/types/purchases";

import { lineRate, type ItemOption } from "@/features/inventory/forms";
import { newKey, selectClass } from "@/shared/ui/form-parts";
import { SidePanel } from "@/shared/ui/side-panel";

const qty = (v: string) => String(Number(Number(v).toFixed(3)));

/* Logs ------------------------------------------------------------------------- */

function LogsBody({ outletSlug, date, archiveId }: { outletSlug: string; date: string; archiveId?: string }) {
  const [logs, setLogs] = useState<PurchaseLog[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    loadPurchaseDayLogsAction(outletSlug, date, archiveId).then((r) => { if (!live) return; if (r.ok) setLogs(r.logs); else setError(r.message); });
    return () => { live = false; };
  }, [outletSlug, date, archiveId]);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!logs) return <LoadingRows label="Loading purchase history" count={4} leading />;
  if (logs.length === 0) return <p className="text-sm text-muted-foreground">No log entries for this day.</p>;
  return (
    <ol className="space-y-5">
      {logs.map((log) => (
        <li key={log.id} className="relative border-l-2 pl-4">
          <span className={cn("absolute -left-[7px] top-1 size-3 rounded-full border-2 border-background", log.kind === "created" ? "bg-emerald-500" : "bg-amber-500")} />
          <p className="text-sm font-semibold">{log.kind === "created" ? "Created" : "Edited"} by {log.actor}</p>
          <p className="mb-2 text-xs text-muted-foreground">{formatDateTime(log.at)}</p>
          {log.kind === "created" && (
            <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm">
              {log.lines?.map((l, i) => (
                <div key={i} className="flex justify-between gap-3"><span>{l.name} <span className="text-muted-foreground">· {qty(l.qty)} × {formatINR(l.rate, true)}</span></span><span className="tabular-nums">{formatINR(l.amount, true)}</span></div>
              ))}
              <div className="flex justify-between border-t pt-1.5 font-semibold"><span>Total</span><span className="tabular-nums">{formatINR(log.total, true)}</span></div>
              {log.notes && <p className="pt-1 text-xs text-muted-foreground">Note: {log.notes}</p>}
            </div>
          )}
          {log.kind === "edited" && (
            <ul className="space-y-2 text-sm">
              {log.changes?.map((c, i) => (
                <li key={i} className="rounded-lg border bg-muted/30 p-3">
                  <p className="font-medium">{c.type === "added" ? "Added" : c.type === "removed" ? "Removed" : "Changed"}: {c.name}</p>
                  {c.from && <p className="text-xs text-muted-foreground">{c.type === "changed" ? "Before" : "Was"}: {c.from.name} · {qty(c.from.qty)} × {formatINR(c.from.rate, true)} = {formatINR(c.from.amount, true)}</p>}
                  {c.to && <p className="text-xs">{c.type === "changed" ? "After" : "Now"}: {c.to.name} · {qty(c.to.qty)} × {formatINR(c.to.rate, true)} = {formatINR(c.to.amount, true)}</p>}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

/* Edit ------------------------------------------------------------------------- */

type EditLine = { key: string; id?: string; itemId: string; qty: string; total: string; origQty?: string; origTotal?: string; origRate?: string };

function EditBody({ outletSlug, date, items, onSaved }: { outletSlug: string; date: string; items: ItemOption[]; onSaved: () => void }) {
  const [lines, setLines] = useState<EditLine[] | null>(null);
  const [extra, setExtra] = useState<ItemOption[]>([]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    let live = true;
    loadPurchaseDayLinesAction(outletSlug, date).then((r) => {
      if (!live) return;
      if (!r.ok) { setError(r.message); return; }
      setLines(r.lines.map((l) => { const total = String(Number((Number(l.qty) * Number(l.rate)).toFixed(4))); return { key: newKey(), id: l.id, itemId: l.itemId, qty: String(Number(l.qty)), total, origQty: String(Number(l.qty)), origTotal: total, origRate: l.rate }; }));
      // Lines may use items that are no longer in the active list; keep them selectable.
      setExtra(r.lines.filter((l) => !items.some((i) => i.id === l.itemId)).map((l) => ({ id: l.itemId, name: l.itemName, code: "", baseUnitId: "", baseUnit: "", avgCost: "0" })));
    });
    return () => { live = false; };
  }, [outletSlug, date, items]);

  if (!lines) return error ? <p className="text-sm text-red-600">{error}</p> : <LoadingRows label="Loading purchase items" count={4} />;
  const options = [...items, ...extra];
  const byId = new Map(options.map((i) => [i.id, i]));
  const update = (key: string, patch: Partial<EditLine>) => setLines((ls) => ls && ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const rateOf = (l: EditLine) => (l.id && l.qty === l.origQty && l.total === l.origTotal ? Number(l.origRate) : lineRate(l));
  const total = lines.reduce((t, l) => t + (Number(l.total) || 0), 0);

  const save = () => {
    const payload = lines.map((l) => { const r = rateOf(l); return { id: l.id, itemId: l.itemId, qty: l.qty, rate: r === null ? "" : l.id && l.qty === l.origQty && l.total === l.origTotal ? l.origRate! : String(Number(r.toFixed(4))) }; });
    if (payload.some((p) => !p.itemId || !p.rate)) { setError("Choose an item and enter a quantity and total price on every line."); return; }
    start(async () => {
      const r = await editPurchaseDayAction(outletSlug, date, payload);
      if (r.ok) { notify(r.message); onSaved(); } else setError(r.message);
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Editing corrects stock and average cost for the changes. It is refused if the day is closed or the stock has already been used.</p>
      {lines.map((l, idx) => {
        const item = byId.get(l.itemId);
        const rate = rateOf(l);
        return (
          <div key={l.key} className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Line {idx + 1}</span>
              <IconAction label="Remove line" icon={Trash2} tone="danger" className="size-7" disabled={lines.length === 1} disabledReason="A purchase day needs at least one line" onClick={() => setLines((ls) => ls && ls.filter((x) => x.key !== l.key))} />
            </div>
            <FormSelect className={cn(selectClass, "mt-0")} value={l.itemId} onChange={(e) => update(l.key, { itemId: e.target.value })}>
              <option value="">Choose item</option>
              {options.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </FormSelect>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-muted-foreground">Qty{item?.baseUnit ? ` (${item.baseUnit})` : ""}<Input className="mt-1" inputMode="decimal" value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} /></label>
              <label className="text-xs text-muted-foreground">Total price (₹)<Input className="mt-1" inputMode="decimal" value={l.total} onChange={(e) => update(l.key, { total: e.target.value })} /></label>
            </div>
            <p className="text-right text-xs text-muted-foreground">Rate: {rate !== null && Number.isFinite(rate) ? formatINR(rate, true) : "—"}{item?.baseUnit ? ` / ${item.baseUnit}` : ""}</p>
          </div>
        );
      })}
      <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => ls && [...ls, { key: newKey(), itemId: "", qty: "", total: "" }])}><Plus />Add line</Button>
      <div className="sticky bottom-0 -mx-5 space-y-2 border-t bg-background px-5 pb-1 pt-3">
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Total <span className="ml-1 font-semibold tabular-nums text-foreground">{formatINR(total, true)}</span></p>
          <Button onClick={save} disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save changes</Button>
        </div>
      </div>
    </div>
  );
}

/* Row actions ------------------------------------------------------------------ */

export function PurchaseDayActions({ outletSlug, date, canEdit, items, archiveId }: { outletSlug: string; date: string; canEdit: boolean; items: ItemOption[]; archiveId?: string }) {
  const [panel, setPanel] = useState<"edit" | "logs" | null>(null);
  const close = () => setPanel(null);
  async function viewInvoice() {
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      notify("Allow pop-ups to open the invoice.");
      return;
    }
    tab.opener = null;
    try {
      const path = `/api/dashboard/outlet/${encodeURIComponent(outletSlug)}/inventory/purchases/invoice/${date}`;
      const response = await apiFetch(archiveId ? `${path}?archive=${encodeURIComponent(archiveId)}` : path);
      if (!response.ok || response.headers.get("content-type") !== "application/pdf") throw new Error("Could not open the invoice.");
      const blob = await response.blob();
      if (tab.closed) return;
      const url = URL.createObjectURL(blob);
      tab.location.replace(url);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      tab.close();
      notify("Could not open the invoice.");
    }
  }

  return (
    <div className="flex items-center justify-end gap-2">
      {canEdit && <IconAction label="Edit purchases" icon={Pencil} active={panel === "edit"} onClick={() => setPanel("edit")} />}
      <IconAction label="Purchase logs" icon={History} active={panel === "logs"} onClick={() => setPanel("logs")} />
      <IconAction label="View invoice (opens in a new tab)" icon={ReceiptText} onClick={() => void viewInvoice()} />
      <SidePanel open={panel === "logs"} onClose={close} title="Purchase logs" subtitle={formatDate(date)}>
        <LogsBody outletSlug={outletSlug} date={date} archiveId={archiveId} />
      </SidePanel>
      {canEdit && (
        <SidePanel open={panel === "edit"} onClose={close} title="Edit purchase" subtitle={formatDate(date)}>
          <EditBody outletSlug={outletSlug} date={date} items={items} onSaved={close} />
        </SidePanel>
      )}
    </div>
  );
}
