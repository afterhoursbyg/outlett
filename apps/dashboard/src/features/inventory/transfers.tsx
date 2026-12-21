"use client";

import { FormInput, FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { DataTable } from "@ui/data-table";
import { Check, Loader2, Search, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";

import { initialActionState } from "@/shared/api/action-state";
import { acceptTransferAction, confirmReturnAction, rejectTransferAction, respondToIssueAction, sendProductTransferAction, sendTransferAction } from "@/features/inventory/api";
import { Button } from "@ui/button";
import { useConfirm } from "@ui/confirm-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatQty } from "@core/lib/format";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

import { labelClass, selectClass, Status } from "@/shared/ui/form-parts";

/** A Biller, Waiter or Staff member who can receive an Outlet Store issue at their sub-outlet. */
export type IssueReceiver = { id: string; name: string; role: string; subOutletId: string };

type StockItem = { kind: "RAW_MATERIAL" | "PRODUCT"; id: string; code: string; name: string; category: string; unit: string; qtyOnHand: string };

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

const modes = {
  // Raw materials out of Outlet Store, sent to a named person who accepts them into their sub-outlet's stock.
  issue: { action: sendTransferAction, title: "Issue from", description: "Stock leaves Outlet Store now and joins the sub-outlet's stock when the person you choose accepts it. If they reject it, it comes back.", to: "Issue to", verb: "Issue" },
  // Products between sub-outlets: leaves now, joins the receiver's stock when they accept.
  product: { action: sendProductTransferAction, title: "Transfer products from", description: "Products leave your stock now and join the other sub-outlet's stock when they accept. If they reject, the products come back.", to: "Send to", verb: "Send" },
} as const;

/**
 * Pick quantities from a list of items and send them to another sub-outlet:
 * raw-material issues from Outlet Store, or product transfers between sub-outlets.
 */
export function TransferComposer({ outletSlug, fromName, items, destinations, today, allowNegative, mode = "issue", switcher, receivers = [] }: { outletSlug: string; fromName: string; items: StockItem[]; destinations: { id: string; name: string }[]; today: string; allowNegative: boolean; mode?: keyof typeof modes; switcher?: React.ReactNode; receivers?: IssueReceiver[] }) {
  const m = modes[mode];
  const active = useFormAction(m.action.bind(null, outletSlug), initialActionState);
  const [dest, setDest] = useState("");
  const [receiver, setReceiver] = useState("");
  const [qty, setQty] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [onlyInStock, setOnlyInStock] = useState(true);
  const [key, setKey] = useState(newKey);
  const [seen, setSeen] = useState(0);
  if (active.state.ok && active.state.at !== seen) {
    setSeen(active.state.at);
    setQty({});
    setKey(newKey());
  }

  const eligible = items;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return eligible.filter((i) => (!onlyInStock || Number(i.qtyOnHand) > 0 || qty[i.id]) && (!q || `${i.name} ${i.category}`.toLowerCase().includes(q)));
  }, [eligible, query, onlyInStock, qty]);
  const lines = eligible.filter((i) => Number(qty[i.id]) > 0).map((i) => ({ itemId: i.id, qty: qty[i.id] }));
  const over = eligible.filter((i) => !allowNegative && Number(qty[i.id]) > Number(i.qtyOnHand));
  const noDestination = destinations.length === 0;
  // Issues go to a named Biller, Waiter or Staff member of the chosen sub-outlet, who must accept them.
  const needsReceiver = mode === "issue";
  const destReceivers = receivers.filter((r) => r.subOutletId === dest);
  const destName = destinations.find((d) => d.id === dest)?.name;
  const missingReceiver = needsReceiver && (!dest || !destReceivers.some((r) => r.id === receiver));

  return (
    <Card className="border-primary/30">
      <CardHeader>
        {switcher}
        <CardTitle>{m.title} {fromName}</CardTitle>
        <CardDescription>{m.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form key={key} onSubmit={active.onSubmit} className="space-y-4">
          <FormInput type="hidden" name="idempotencyKey" value={key} />
          <FormInput type="hidden" name="lines" value={JSON.stringify(lines)} />
          <div className={cn("grid gap-4", needsReceiver ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
              <label className={labelClass}>
                {m.to}
                <FormSelect name="toSubOutletId" className={selectClass} required value={dest} onChange={(e) => { setDest(e.target.value); setReceiver(""); }} disabled={noDestination}>
                  <option value="" disabled>{noDestination ? "No active sub-outlets" : "Choose sub-outlet"}</option>
                  {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </FormSelect>
              </label>
            {needsReceiver && (
              <label className={labelClass}>
                Received by
                <FormSelect name="receiverId" className={selectClass} required value={receiver} onChange={(e) => setReceiver(e.target.value)} disabled={!dest || destReceivers.length === 0}>
                  <option value="" disabled>{!dest ? "Choose a sub-outlet first" : destReceivers.length === 0 ? "Nobody assigned here" : "Choose person"}</option>
                  {destReceivers.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.role}</option>)}
                </FormSelect>
              </label>
            )}
            <label className={labelClass}>Date<Input className="mt-1.5" name="occurredOn" type="date" defaultValue={today} max={today} required /></label>
            <label className={labelClass}>Note<Input className="mt-1.5" name="note" placeholder="Optional" /></label>
          </div>
          {needsReceiver && dest && destReceivers.length === 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Nobody works at {destName} yet, so there is no one to receive this. An owner can add or assign a Biller, Waiter or Staff member there on the Team page.</p>}
          {noDestination && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{mode === "product" ? "No other sub-outlet keeps product stock. An owner can turn it on under Sub-outlets." : "There are no active destinations. An owner can add more under Sub-outlets."}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" placeholder="Search items" />
            </div>
            <label className="flex items-center gap-2 text-sm"><FormInput type="checkbox" checked={onlyInStock} onChange={(e) => setOnlyInStock(e.target.checked)} className="size-4 accent-[var(--primary)]" />Only items in stock</label>
          </div>

          <DataTable className="mx-0 px-0 max-h-[420px] overflow-auto rounded-lg border" tableClassName="min-w-[520px]">
              <thead className="sticky top-0 bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr><th className="p-2.5 font-medium">Item</th><th className="p-2.5 text-right font-medium">On hand</th><th className="w-40 p-2.5 font-medium">Quantity</th></tr>
              </thead>
              <tbody>
                {visible.length === 0 && <tr><td colSpan={3} className="p-6 text-center text-muted-foreground">No items to show.</td></tr>}
                {visible.map((i) => {
                  const tooMuch = !allowNegative && Number(qty[i.id]) > Number(i.qtyOnHand);
                  return (
                    <tr key={i.id} className={cn("border-t", Number(qty[i.id]) > 0 && "bg-secondary/40")}>
                      <td className="p-2.5"><p className="font-medium">{i.name}</p><p className="text-xs text-muted-foreground">{i.kind === "PRODUCT" ? "Product" : i.category}</p></td>
                      <td className={cn("p-2.5 text-right tabular-nums", Number(i.qtyOnHand) <= 0 && "text-muted-foreground")}>{formatQty(i.qtyOnHand, i.unit)}</td>
                      <td className="p-2">
                        <div className="relative">
                          <Input value={qty[i.id] ?? ""} onChange={(e) => setQty((q) => ({ ...q, [i.id]: e.target.value }))} inputMode="decimal" placeholder="0" aria-label={`Quantity of ${i.name}`} className={cn("pr-10", tooMuch && "border-red-400 focus-visible:ring-red-200")} />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{i.unit}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>

          {over.length > 0 && <p className="text-sm text-red-600">More than on hand: {over.map((i) => i.name).join(", ")}.</p>}
          <Status state={active.state} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={active.pending || lines.length === 0 || over.length > 0 || noDestination || missingReceiver}>
              {active.pending && <Loader2 className="animate-spin" />}
              {`${m.verb} ${lines.length || ""} item${lines.length === 1 ? "" : "s"}`}
            </Button>
            {lines.length > 0 && <Button type="button" variant="ghost" onClick={() => setQty({})}>Clear</Button>}
          </div>
        </Form>
      </CardContent>
    </Card>
  );
}

type ComposerSide = { fromName: string; items: StockItem[]; destinations: { id: string; name: string }[]; receivers?: IssueReceiver[] };

/**
 * One transfer box with a "what to transfer" switch: raw materials go out from
 * Outlet Store, products go from this sub-outlet to another. Only the chosen
 * kind of item is listed. The switch only shows when both are possible here.
 */
export function TransferPanel({ outletSlug, today, allowNegative, raw, product }: { outletSlug: string; today: string; allowNegative: boolean; raw: ComposerSide | null; product: ComposerSide | null }) {
  const [kind, setKind] = useState<"RAW_MATERIAL" | "PRODUCT">(raw ? "RAW_MATERIAL" : "PRODUCT");
  const side = kind === "PRODUCT" ? product : raw;
  if (!side) return null;
  const switcher = raw && product ? (
    <div role="tablist" aria-label="What to transfer" className="mb-3 inline-flex w-fit rounded-lg border bg-background p-1">
      {([["RAW_MATERIAL", "Raw materials"], ["PRODUCT", "Products"]] as const).map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition-colors", kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          {label}
        </button>
      ))}
    </div>
  ) : undefined;
  // Keyed by kind so switching starts a fresh form (quantities, destination and idempotency key).
  return <TransferComposer key={kind} mode={kind === "PRODUCT" ? "product" : "issue"} outletSlug={outletSlug} today={today} allowNegative={allowNegative} switcher={switcher} {...side} />;
}

/** Accept / reject buttons for a transfer waiting at this sub-outlet. */
export function TransferDecision({ outletSlug, transferId, transferNo }: { outletSlug: string; transferId: string; transferNo: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ask = useConfirm();
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <IconAction label="Reject transfer" icon={X} tone="danger" disabled={pending} onClick={async () => {
          const answer = await ask({
            title: `Reject ${transferNo}?`,
            description: "The stock goes back to the sender. Nothing is added here.",
            actionLabel: "Reject transfer",
            destructive: true,
            reason: { label: "Reason for rejecting", placeholder: "e.g. Wrong item sent, damaged in transit" },
          });
          if (!answer?.reason) return;
          start(async () => { const r = await rejectTransferAction(outletSlug, transferId, answer.reason!); setError(r.ok ? "" : r.message); if (r.ok) notify(r.message); });
        }} />
        <IconAction label="Accept into stock" icon={Check} tone="success" pending={pending} onClick={() => start(async () => { const r = await acceptTransferAction(outletSlug, transferId); setError(r.ok ? "" : r.message); if (r.ok) notify(r.message); })} />
      </div>
      {error && <p className="max-w-64 text-right text-xs text-red-600">{error}</p>}
    </div>
  );
}

type IssueLine = { id: string; name: string; unit: string; qty: string };

/**
 * The named receiver's answer to an Outlet Store issue: accept everything, or
 * reject some items. Rejected quantities wait as a return until an inventory
 * manager, manager or owner confirms it; the rest joins this sub-outlet's stock.
 */
export function IssueResponse({ outletSlug, transferId, lines }: { outletSlug: string; transferId: string; transferNo: string; lines: IssueLine[] }) {
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const send = (rejects: { lineId: string; qty: string }[], why?: string) => start(async () => {
    const r = await respondToIssueAction(outletSlug, transferId, rejects, why);
    setError(r.ok ? "" : r.message);
    if (r.ok) { notify(r.message); setRejecting(false); }
  });
  const picked = lines.filter((l) => Number(qty[l.id]) > 0);
  const tooMuch = lines.filter((l) => Number(qty[l.id]) > Number(l.qty));
  const fmt = (n: number, unit: string) => formatQty(String(Number(n.toFixed(3))), unit);

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <IconAction label={rejecting ? "Close" : "Reject items"} icon={X} tone="danger" active={rejecting} disabled={pending} onClick={() => { setRejecting((v) => !v); setError(""); }} />
        <IconAction label="Accept all into stock" icon={Check} tone="success" pending={pending && !rejecting} disabled={rejecting} onClick={() => send([])} />
      </div>
      {rejecting && (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
          <p className="text-xs text-muted-foreground">Enter how much of each item you are sending back. Everything else is accepted into your stock. The store checks the return before it goes back.</p>
          <ul className="space-y-2">
            {lines.map((l) => {
              const back = Math.min(Number(qty[l.id]) || 0, Number(l.qty));
              return (
                <li key={l.id} className="grid grid-cols-[1fr_9rem] items-center gap-3 max-sm:grid-cols-1">
                  <div className="min-w-0">
                    <p className="font-medium">{l.name}</p>
                    <p className="text-xs text-muted-foreground">Sent {formatQty(l.qty, l.unit)}{back > 0 && ` · you keep ${fmt(Number(l.qty) - back, l.unit)}`}</p>
                  </div>
                  <div className="relative">
                    <Input value={qty[l.id] ?? ""} onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))} inputMode="decimal" placeholder="0" aria-label={`Quantity of ${l.name} to reject`} className={cn("pr-10", Number(qty[l.id]) > Number(l.qty) && "border-red-400")} />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{l.unit}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          <label className="block text-xs font-medium">
            Reason
            <Input className="mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. 2 kg damaged, wrong item sent" />
          </label>
          {tooMuch.length > 0 && <p className="text-xs text-red-600">You can&apos;t reject more than was sent: {tooMuch.map((l) => l.name).join(", ")}.</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button type="button" size="sm" variant="destructive" disabled={pending || picked.length === 0 || tooMuch.length > 0 || reason.trim().length < 3} onClick={() => send(picked.map((l) => ({ lineId: l.id, qty: String(Number(qty[l.id])) })), reason)}>
              {pending && <Loader2 className="animate-spin" />}Send back {picked.length} item{picked.length === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-right text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** Inventory manager, manager or owner: check a return. Confirm puts it back in Outlet Store; decline leaves it with the sub-outlet. */
export function ReturnCheck({ outletSlug, transferId, transferNo }: { outletSlug: string; transferId: string; transferNo: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ask = useConfirm();
  const decide = (confirm: boolean, note?: string) => start(async () => {
    const r = await confirmReturnAction(outletSlug, transferId, confirm, note);
    setError(r.ok ? "" : r.message);
    if (r.ok) notify(r.message);
  });
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <IconAction label="Decline return" icon={X} tone="danger" disabled={pending} onClick={async () => {
          const answer = await ask({ title: `Decline the return for ${transferNo}?`, description: "Use this when the items did not come back. The sub-outlet keeps them in its stock.", actionLabel: "Decline return", destructive: true, reason: { label: "What was wrong", placeholder: "e.g. Only 1 kg came back" } });
          if (answer?.reason) decide(false, answer.reason);
        }} />
        <IconAction label="Confirm return" icon={Check} tone="success" pending={pending} onClick={async () => {
          if (await ask({ title: `Confirm the return for ${transferNo}?`, description: "The items go back into Outlet Store's stock.", actionLabel: "Confirm return" })) decide(true);
        }} />
      </div>
      {error && <p className="max-w-64 text-right text-xs text-red-600">{error}</p>}
    </div>
  );
}
