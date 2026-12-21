"use client";

import { FormInput, FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { DataTable } from "@ui/data-table";
import { Archive, ArchiveRestore, Check, Loader2, Plus, Power, PowerOff, Trash2, X } from "lucide-react";
import Link from "@outlett/api-client/router";
import { useEffect, useMemo, useState, useTransition } from "react";

import { initialActionState } from "@/shared/api/action-state";
import {
  createItemAction,
  decideWastageAction,
  deleteItemAction,
  logWastageAction,
  postPurchaseAction,
  toggleItemAction,
  toggleSupplierAction,
  updateItemAction,
} from "@/features/inventory/api";
import { Button } from "@ui/button";
import {
  useConfirm,
  type ConfirmOptions,
} from "@ui/confirm-dialog";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatINR, formatQty, humanize } from "@core/lib/format";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";
import { wastageReasons } from "@outlett/validators/inventory";

import { DeleteButton, labelClass, newKey, selectClass, Status } from "@/shared/ui/form-parts";

/* Items ------------------------------------------------------------------------ */

export type EditableItem = {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  baseUnitId: string;
  lowStockAlert: string;
  parLevel: string | null;
  hasMovements: boolean;
  kind?: "RAW_MATERIAL" | "PRODUCT";
};

const trimQty = (v: string | null) => (v == null ? "" : String(Number(v)));

/**
 * Create (no `item`) or edit (with `item`) an item. The code is assigned by the
 * server (RM001, RM002, …); `nextCode` is only a preview for the create form.
 */
export function ItemForm({
  kind = "RAW_MATERIAL",
  outletSlug,
  categories,
  units,
  item,
  nextCode,
  onSaved,
}: {
  kind?: "RAW_MATERIAL" | "PRODUCT";
  outletSlug: string;
  categories: { id: string; name: string }[];
  units: { id: string; symbol: string; name: string }[];
  item?: EditableItem;
  nextCode?: string;
  onSaved?: () => void;
}) {
  const action = item
    ? updateItemAction.bind(null, outletSlug, item.id)
    : createItemAction.bind(null, outletSlug);
  const { state, pending, onSubmit, formKey } = useFormAction(
    action,
    initialActionState,
  );
  // Tell the parent after the render commits (closing the row from inside render is not allowed).
  useEffect(() => {
    if (state.ok && state.at) onSaved?.();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per successful save
  const baseLocked = !!item?.hasMovements;
  const isProduct = kind === "PRODUCT" || item?.kind === "PRODUCT";
  const [openQty, setOpenQty] = useState("");
  const [openAmount, setOpenAmount] = useState("");
  // Products take a total amount; the per-unit cost the ledger needs is worked out from it.
  const openCost =
    Number(openQty) > 0 && openAmount.trim() !== "" && Number(openAmount) >= 0
      ? String(Number((Number(openAmount) / Number(openQty)).toFixed(4)))
      : "";

  if ((!isProduct && categories.length === 0) || units.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Add at least one{" "}
        <Link
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`/outlet/${outletSlug}/inventory/categories`}
        >
          category
        </Link>{" "}
        and one{" "}
        <Link
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`/outlet/${outletSlug}/inventory/units`}
        >
          unit
        </Link>{" "}
        before adding items.
      </p>
    );
  }

  return (
    <Form
      key={item ? item.id : formKey}
      onSubmit={onSubmit}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {!item && <FormInput type="hidden" name="kind" value={kind} />}
      <div className={labelClass}>
        Code
        <p className="mt-1.5 flex h-9 items-center rounded-lg border border-dashed bg-muted/50 px-3 font-mono text-sm text-muted-foreground">
          {item?.code ?? nextCode ?? "Auto"}
        </p>
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          {item ? "Codes never change." : "Assigned automatically."}
        </span>
      </div>
      <label className={cn(labelClass, "lg:col-span-3")}>
        Name
        <Input
          className="mt-1.5"
          name="name"
          defaultValue={item?.name}
          placeholder={isProduct ? "Product name" : "Whole wheat flour"}
          required
        />
      </label>
      {!isProduct && (
      <label className={labelClass}>
        Category
        <FormSelect
          name="categoryId"
          className={selectClass}
          defaultValue={item?.categoryId ?? ""}
          required
        >
          <option value="" disabled>
            Choose…
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </FormSelect>
      </label>
      )}
      <label className={labelClass}>
        Base unit
        {baseLocked && (
          <FormInput type="hidden" name="baseUnitId" value={item.baseUnitId} />
        )}
        <FormSelect
          name={baseLocked ? undefined : "baseUnitId"}
          className={selectClass}
          defaultValue={item?.baseUnitId ?? ""}
          disabled={baseLocked}
          required
        >
          <option value="" disabled>
            Choose…
          </option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.symbol} · {u.name}
            </option>
          ))}
        </FormSelect>
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          {baseLocked
            ? "Locked: stock has moved in this unit."
            : "Stock, purchases and wastage use this unit."}
        </span>
      </label>
      {!isProduct && (
        <>
      <label className={labelClass}>
        Low stock alert
        <Input
          className="mt-1.5"
          name="lowStockAlert"
          inputMode="decimal"
          defaultValue={trimQty(item?.lowStockAlert ?? null)}
          placeholder="0 = no alert"
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          Alert when stock falls to or below this.
        </span>
      </label>
      <label className={labelClass}>
        Par level
        <Input
          className="mt-1.5"
          name="parLevel"
          inputMode="decimal"
          defaultValue={trimQty(item?.parLevel ?? null)}
          placeholder="Optional"
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          The quantity you like to keep on hand.
        </span>
      </label>
        </>
      )}
      {!item && (
        <div className="rounded-lg border bg-muted/40 p-3 sm:col-span-2 lg:col-span-4">
          <p className="text-sm font-medium">
            Opening stock{" "}
            <span className="font-normal text-muted-foreground">
              (optional, in the base unit, posted today to {kind === "PRODUCT" ? "this sub-outlet" : "Outlet Store"})
            </span>
          </p>
          <div className="mt-2 grid max-w-md grid-cols-2 gap-3">
            <Input
              name="openingQty"
              inputMode="decimal"
              placeholder="Quantity"
              aria-label="Opening quantity"
              value={isProduct ? openQty : undefined}
              onChange={isProduct ? (e) => setOpenQty(e.target.value) : undefined}
            />
            {isProduct ? (
              <>
                <FormInput type="hidden" name="openingCost" value={openCost} />
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    value={openAmount}
                    onChange={(e) => setOpenAmount(e.target.value)}
                    inputMode="decimal"
                    placeholder="Total amount"
                    aria-label="Opening stock amount"
                    className="pl-6"
                  />
                </div>
              </>
            ) : (
              <Input
                name="openingCost"
                inputMode="decimal"
                placeholder="Cost ₹ per base unit"
                aria-label="Opening unit cost"
              />
            )}
          </div>
          {isProduct && openCost && (
            <p className="mt-2 text-xs text-muted-foreground">
              Works out to ₹{openCost} per unit.
            </p>
          )}
        </div>
      )}
      <div className="space-y-3 sm:col-span-2 lg:col-span-4">
        <Status state={state} />
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {item ? "Save changes" : isProduct ? "Save product" : "Save raw material"}
        </Button>
      </div>
    </Form>
  );
}

/* Purchases -------------------------------------------------------------------- */

export type ItemOption = {
  kind?: "RAW_MATERIAL" | "PRODUCT";
  id: string;
  name: string;
  code: string;
  baseUnitId: string;
  baseUnit: string;
  avgCost: string;
};
type Line = { key: string; itemId: string; qty: string; total: string };

/** Per-unit rate derived from the line's total price, at the server's 4-decimal scale. */
export function lineRate(line: Pick<Line, "qty" | "total">): number | null {
  const qty = Number(line.qty);
  const total = Number(line.total);
  if (!(qty > 0) || line.total.trim() === "" || !Number.isFinite(total)) return null;
  return total / qty;
}

export function PurchaseForm({
  outletSlug,
  items,
  today,
  destinations = [],
  receivers = [],
}: {
  outletSlug: string;
  items: ItemOption[];
  today: string;
  /** Sub-outlets the purchase can be issued to straight away; empty hides the option. */
  destinations?: { id: string; name: string }[];
  /** Billers, Waiters and Staff by sub-outlet: an issued purchase goes to one of them to accept. */
  receivers?: { id: string; name: string; role: string; subOutletId: string }[];
}) {
  const { state, pending, onSubmit } = useFormAction(
    postPurchaseAction.bind(null, outletSlug),
    initialActionState,
  );
  const blank = (): Line => ({ key: newKey(), itemId: "", qty: "", total: "" });
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [lastOk, setLastOk] = useState(0);
  const [issue, setIssue] = useState(false);
  const [issueTo, setIssueTo] = useState("");
  const [issueUser, setIssueUser] = useState("");
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const issueName = destinations.find((d) => d.id === issueTo)?.name;
  const issueReceivers = receivers.filter((r) => r.subOutletId === issueTo);
  const issueBlocked = issue && (!issueTo || !issueReceivers.some((r) => r.id === issueUser));

  if (state.ok && state.at !== lastOk) {
    setLastOk(state.at);
    setLines([blank()]);
    setIdempotencyKey(newKey());
  }

  const update = (key: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const estimate = lines.reduce((sum, l) => sum + (Number(l.total) || 0), 0);
  const payload = JSON.stringify(
    lines
      .filter((l) => l.itemId)
      .map((l) => {
        const rate = lineRate(l);
        return {
          itemId: l.itemId,
          qty: l.qty,
          // Trim trailing zeros so the value fits the decimal(4) validator.
          rate: rate === null ? "" : String(Number(rate.toFixed(4))),
        };
      }),
  );

  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Add at least one item in this sub-outlet before recording a purchase.
      </p>
    );
  }

  return (
    <Form key={lastOk} onSubmit={onSubmit} className="space-y-4">
      <FormInput type="hidden" name="lines" value={payload} />
      <FormInput type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <label className={cn(labelClass, "block max-w-xs")}>
        Purchase date
        <Input
          className="mt-1.5"
          name="invoiceDate"
          type="date"
          defaultValue={today}
          max={today}
          required
        />
      </label>

      <DataTable className="mx-0 px-0 overflow-x-auto rounded-lg border" tableClassName="min-w-[640px]">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="p-2.5 font-medium">Item</th>
              <th className="w-32 p-2.5 font-medium">Qty</th>
              <th className="w-40 p-2.5 font-medium">Total price</th>
              <th className="w-36 p-2.5 text-right font-medium">Rate / unit</th>
              <th className="w-20 p-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const item = byId.get(line.itemId);
              const rate = lineRate(line);
              const avgCost = Number(item?.avgCost);
              return (
                <tr key={line.key} className="border-t">
                  <td className="p-2">
                    <FormSelect
                      className={cn(selectClass, "mt-0")}
                      value={line.itemId}
                      onChange={(e) => {
                        update(line.key, { itemId: e.target.value });
                      }}
                    >
                      <option value="">Choose item</option>
                      {(["RAW_MATERIAL", "PRODUCT"] as const).map((k) => {
                        const group = items.filter((i) => (i.kind ?? "RAW_MATERIAL") === k);
                        if (group.length === 0) return null;
                        const options = group.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ));
                        return items.some((i) => i.kind === "PRODUCT") ? (
                          <optgroup key={k} label={k === "PRODUCT" ? "Products" : "Raw materials"}>
                            {options}
                          </optgroup>
                        ) : (
                          options
                        );
                      })}
                    </FormSelect>
                  </td>
                  <td className="p-2">
                    <div className="relative">
                      <Input
                        value={line.qty}
                        onChange={(e) =>
                          update(line.key, { qty: e.target.value })
                        }
                        inputMode="decimal"
                        placeholder="0"
                        className="pr-10"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        {item?.baseUnit}
                      </span>
                    </div>
                  </td>
                  <td className="p-2">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                        ₹
                      </span>
                      <Input
                        value={line.total}
                        onChange={(e) =>
                          update(line.key, { total: e.target.value })
                        }
                        inputMode="decimal"
                        placeholder="0.00"
                        aria-label="Total price"
                        className="pl-6"
                      />
                    </div>
                  </td>
                  <td className="p-2 text-right tabular-nums">
                    {rate !== null ? (
                      <span className="font-medium">
                        {formatINR(rate, true)}
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          / {item?.baseUnit ?? "unit"}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {avgCost > 0
                          ? `Avg ${formatINR(avgCost, true)} / ${item?.baseUnit ?? "unit"}`
                          : "—"}
                      </span>
                    )}
                  </td>
                  <td className="p-2 text-right">
                    <IconAction type="button"
                      label="Remove line"
                      icon={Trash2}
                      tone="danger"
                      disabled={lines.length === 1}
                      disabledReason="A purchase needs at least one line"
                      onClick={() =>
                        setLines((ls) => ls.filter((l) => l.key !== line.key))
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setLines((ls) => [...ls, blank()])}
        >
          <Plus />
          Add line
        </Button>
        <p className="text-sm text-muted-foreground">
          Estimated total{" "}
          <span className="ml-2 text-base font-semibold tabular-nums text-foreground">
            {formatINR(estimate, true)}
          </span>
        </p>
      </div>
      <label className={labelClass}>
        Notes
        <Input className="mt-1.5" name="notes" placeholder="Optional" />
      </label>
      {destinations.length > 0 && (
        <div className="rounded-lg border bg-muted/40 p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <FormInput
              type="checkbox"
              className="size-4 accent-primary"
              checked={issue}
              onChange={(e) => setIssue(e.target.checked)}
            />
            Issue purchase
            <span className="font-normal text-muted-foreground">
              (send the full quantity on to a sub-outlet)
            </span>
          </label>
          {issue && (
            <div className="mt-3 grid max-w-xl gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Issue to
                <FormSelect
                  className={selectClass}
                  name="issueToSubOutletId"
                  value={issueTo}
                  onChange={(e) => { setIssueTo(e.target.value); setIssueUser(""); }}
                  required
                >
                  <option value="">Choose sub-outlet</option>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </FormSelect>
              </label>
              <label className={labelClass}>
                Received by
                <FormSelect
                  className={selectClass}
                  name="issueToUserId"
                  value={issueUser}
                  onChange={(e) => setIssueUser(e.target.value)}
                  disabled={!issueTo || issueReceivers.length === 0}
                  required
                >
                  <option value="">{!issueTo ? "Choose a sub-outlet first" : issueReceivers.length === 0 ? "Nobody assigned here" : "Choose person"}</option>
                  {issueReceivers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.role}
                    </option>
                  ))}
                </FormSelect>
              </label>
              {issueTo && issueReceivers.length === 0 && (
                <p className="text-xs text-amber-800 sm:col-span-2">Nobody works at {issueName} yet. An owner can assign a Biller, Waiter or Staff member there on the Team page.</p>
              )}
              <p className="text-xs text-muted-foreground sm:col-span-2">The stock joins {issueName ?? "the sub-outlet"}&apos;s stock when this person accepts it.</p>
            </div>
          )}
        </div>
      )}
      <Status state={state} />
      <Button type="submit" disabled={pending || issueBlocked}>
        {pending && <Loader2 className="animate-spin" />}
        {issue ? `Post purchase and issue${issueName ? ` to ${issueName}` : ""}` : "Post purchase to Outlet Store"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Enter the total price paid for each item; the rate per base unit is
        worked out from the quantity. Posting is
        final: stock and average cost update immediately. Purchases always land
        in Outlet Store; with Issue purchase, the same quantities are then
        issued to the chosen sub-outlet in one step.
      </p>
    </Form>
  );
}

/* Wastage ---------------------------------------------------------------------- */

export function WastageForm({
  outletSlug,
  items,
  today,
  threshold,
  forApproval = false,
}: {
  outletSlug: string;
  items: (ItemOption & { qtyOnHand: string })[];
  today: string;
  threshold: string;
  /** Staff: no costs are shown, and every entry waits for an inventory manager, manager or owner. */
  forApproval?: boolean;
}) {
  const { state, pending, onSubmit } = useFormAction(
    logWastageAction.bind(null, outletSlug),
    initialActionState,
  );
  const [itemId, setItemId] = useState("");
  const [qty, setQty] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [lastOk, setLastOk] = useState(0);
  if (state.ok && state.at !== lastOk) {
    setLastOk(state.at);
    setItemId("");
    setQty("");
    setIdempotencyKey(newKey());
  }
  const item = items.find((i) => i.id === itemId);
  const value = (Number(qty) || 0) * Number(item?.avgCost ?? 0);
  const needsApproval = Number(threshold) > 0 && value > Number(threshold);

  return (
    <Form
      key={lastOk}
      onSubmit={onSubmit}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <FormInput type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <label className={cn(labelClass, "lg:col-span-2")}>
        Item
        <FormSelect
          name="itemId"
          className={selectClass}
          required
          value={itemId}
          onChange={(e) => setItemId(e.target.value)}
        >
          <option value="" disabled>
            Choose item
          </option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} · {formatQty(i.qtyOnHand, i.baseUnit)} on hand
            </option>
          ))}
        </FormSelect>
      </label>
      <label className={labelClass}>
        Quantity
        <div className="relative">
          <Input
            className="mt-1.5 pr-10"
            name="qty"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
          />
          <span className="absolute right-2.5 top-1/2 mt-[3px] -translate-y-1/2 text-xs text-muted-foreground">
            {item?.baseUnit}
          </span>
        </div>
      </label>
      <label className={labelClass}>
        Date
        <Input
          className="mt-1.5"
          name="occurredOn"
          type="date"
          defaultValue={today}
          max={today}
          required
        />
      </label>
      <label className={labelClass}>
        Reason
        <FormSelect name="reason" className={selectClass} defaultValue="SPOILAGE">
          {wastageReasons.map((r) => (
            <option key={r} value={r}>
              {humanize(r)}
            </option>
          ))}
        </FormSelect>
      </label>
      <label className={cn(labelClass, "sm:col-span-1 lg:col-span-3")}>
        Note
        <Input className="mt-1.5" name="note" placeholder="What happened?" />
      </label>
      <div className="space-y-3 sm:col-span-2 lg:col-span-4">
        {forApproval ? (
          <p className="text-sm text-muted-foreground">An inventory manager, manager or owner checks this before anything leaves your stock.</p>
        ) : item && Number(qty) > 0 && (
          <p
            className={cn(
              "text-sm",
              needsApproval ? "text-amber-700" : "text-muted-foreground",
            )}
          >
            Estimated value {formatINR(value, true)} at average cost.
            {needsApproval &&
              ` Above the ${formatINR(threshold)} threshold: an owner must approve it before stock moves.`}
          </p>
        )}
        <Status state={state} />
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}{forApproval ? "Send for approval" : "Log wastage"}
        </Button>
      </div>
    </Form>
  );
}

/* Row buttons ------------------------------------------------------------------ */

/**
 * Small inline button that runs a bound server action and shows the error,
 * if any. Pass `confirm` for important actions: the user must type "confirm".
 */
const rowActionIcons = { activate: Power, deactivate: PowerOff, archive: Archive, restore: ArchiveRestore, approve: Check, reject: X } as const;

export function RowAction({
  kind,
  outletSlug,
  id,
  value,
  label,
  icon,
  tone,
  confirm,
}: {
  kind: "item" | "supplier" | "wastage";
  outletSlug: string;
  id: string;
  value: boolean;
  /** Tooltip and accessible name of the icon button. */
  label: string;
  /** A name, not a component, so server pages can pass it too. */
  icon: keyof typeof rowActionIcons;
  tone?: React.ComponentProps<typeof IconAction>["tone"];
  confirm?: ConfirmOptions;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ask = useConfirm();
  const fn =
    kind === "item"
      ? toggleItemAction
      : kind === "supplier"
        ? toggleSupplierAction
        : decideWastageAction;
  async function run() {
    if (confirm && !(await ask(confirm))) return;
    start(async () => {
      const r = await fn(outletSlug, id, value);
      setError(r.ok ? "" : r.message);
      if (r.ok) notify(r.message);
    });
  }
  return (
    <span className="inline-flex flex-col items-end">
      <IconAction label={label} icon={rowActionIcons[icon]} tone={tone} pending={pending} onClick={run} />
      {error && (
        <span className="mt-1 max-w-48 text-right text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}

/**
 * Never-used items delete outright. Items with history must be deactivated
 * first; they are then removed from every list but kept for past records.
 */
export function DeleteItemButton({
  outletSlug,
  itemId,
  name,
  hasMovements,
  active,
}: {
  outletSlug: string;
  itemId: string;
  name: string;
  hasMovements: boolean;
  active: boolean;
}) {
  const confirmText = hasMovements
    ? "It disappears from raw materials, stock and forms. Past purchases, transfers and closings keep showing it. Its stock must be zero."
    : "This cannot be undone.";
  return (
    <DeleteButton
      label="Delete"
      action={() => deleteItemAction(outletSlug, itemId)}
      confirmTitle={`Delete ${name}?`}
      confirmText={confirmText}
      disabledReason={
        hasMovements && active
          ? "Has stock history: deactivate it first, then delete"
          : undefined
      }
    />
  );
}
