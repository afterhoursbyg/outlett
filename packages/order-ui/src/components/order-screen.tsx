"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  Bike,
  ChevronUp,
  List,
  Loader2,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Send,
  NotepadText,
  Triangle,
  User,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { PaperBag } from "lucide-react";
import Link from "@outlett/api-client/router";
import { useRouter } from "@outlett/api-client/router";
import { useEffect, useMemo, useRef, useState } from "react";

import { ErrorNote, Modal, ScreenState } from "./modal";
import { Tip } from "./tip";
import {
  orderQueryOptions,
  useBilling,
  useCancelOrder,
  useChangeItem,
  useDiscount,
  useEditBill,
  useFloor,
  useGenerateBill,
  useMenu,
  useOrder,
  usePacking,
  useSendKot,
  useSettle,
  useTip,
  useShiftTable,
  useUpdateDetails,
} from "../lib/billing-client";
import { formatDateTime, formatINR } from "@core/lib/format";
import { menuAreaKey, menuOptions } from "@outlett/types/menu";
import type { BillingMenu, OrderDetail, OrderType } from "@outlett/types/billing";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { cn } from "@ui/utils";

const typeLabel: Record<OrderType, string> = {
  DINE_IN: "Dine In",
  TAKEAWAY: "Pick Up",
  DELIVERY: "Delivery",
};
const typeIcon = {
  DINE_IN: UtensilsCrossed,
  TAKEAWAY: PaperBag,
  DELIVERY: Bike,
} as const;
const statusBadge = {
  OPEN: ["Running", "warning"],
  BILLED: ["Bill printed", "success"],
  SETTLED: ["Settled", "success"],
  CANCELLED: ["Cancelled", "destructive"],
} as const;
const ALL = "all";
const NONE = "none";
const money = (v: string | number) => formatINR(v, true);
const round2 = (n: number) => Math.round(n * 100) / 100;
/** Quantities carry up to three decimals. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;

const MODES = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
  ["other", "Other"],
] as const;
type PayMode = (typeof MODES)[number][0];
type Pay = Record<PayMode, string>;
type Details = { name: string; phone: string; persons: string; note: string };
type Panel = "table" | "customer" | "persons" | "note" | null;
type PartMode = "cash" | "upi" | "card";
/** "unpaid" is the starting choice: the bill is printed and stays open until a payment mode is picked. */
type PayChoice = PartMode | "other" | "part" | "unpaid";
const PART_MODES = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"]] as const;
type CartLine = {
  key: string;
  variantId?: string;
  menuItemId: string;
  name: string;
  price: number;
  /** Percent added on top of the price. */
  taxPercent: number;
  qty: number;
  /** For the kitchen, about this item only. */
  note?: string;
};
type Print = {
  order: OrderDetail;
  what: "bill" | { kot: number };
  leave?: boolean;
} | null;

/**
 * Takes an order from first tap to settled bill. `orderId` is null while a new order is being
 * started: nothing is saved until the first KOT. Waiters get the tablet flow (Send KOT first);
 * the counter gets payment mode, "It's paid" and print shortcuts.
 */
export function OrderScreen({
  orderId: initialId,
  initialType = "TAKEAWAY",
  initialTableId,
  autoPrint = false,
  showAmounts = false,
  editBill = false,
}: {
  orderId: string | null;
  initialType?: OrderType;
  initialTableId?: string;
  autoPrint?: boolean;
  /** Opened from the eye on a table: start with the bill amounts (subtotal, discount, tip) showing. */
  showAmounts?: boolean;
  /** Opened from Edit on the Orders screen: the items are locked; only the discount and the payment can change. */
  editBill?: boolean;
}) {
  const session = useBilling();
  const { base, mode, can, outletName, subOutlet } = session;
  const captain = mode === "captain";
  const router = useRouter();
  const client = useQueryClient();

  const [orderId, setOrderId] = useState(initialId);
  const [draftType, setDraftType] = useState<OrderType>(initialType);
  const [tableId, setTableId] = useState(initialTableId ?? "");
  const [category, setCategory] = useState(ALL);
  const [categoryPicker, setCategoryPicker] = useState(false);
  const [q, setQ] = useState("");
  const [code, setCode] = useState("");
  const [variantItemId, setVariantItemId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  /** The unsent item whose note box is open. */
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [details, setDetails] = useState<Details>({
    name: "",
    phone: "",
    persons: "",
    note: "",
  });
  const [panel, setPanel] = useState<Panel>(null);
  const [sheet, setSheet] = useState(showAmounts || editBill);
  const [printKot, setPrintKot] = useState(false);
  const [dialog, setDialog] = useState<"settle" | "cancel" | null>(
    null,
  );
  const [payChoice, setPayChoice] = useState<PayChoice>("unpaid");
  const [more, setMore] = useState(false);
  const [extras, setExtras] = useState(showAmounts || editBill);
  const [tipDraft, setTipDraft] = useState("");
  const [packingDraft, setPackingDraft] = useState("");
  const [customerPaid, setCustomerPaid] = useState("");
  const [overlay, setOverlay] = useState<"discount" | null>(null);
  const [partMode, setPartMode] = useState<PartMode>("cash");
  const [partAmount, setPartAmount] = useState("");
  const [parts, setParts] = useState<Partial<Record<PartMode, string>>>({});
  const [paid, setPaid] = useState(false);
  const [print, setPrint] = useState<Print>(null);
  const [error, setError] = useState("");

  const menuQuery = useMenu();
  const orderQuery = useOrder(orderId);
  const floor = useFloor();
  const kot = useSendKot();
  const change = useChangeItem();
  const discountMutation = useDiscount();
  const tipMutation = useTip();
  const packingMutation = usePacking();
  const bill = useGenerateBill();
  const settle = useSettle();
  const cancel = useCancelOrder();
  const update = useUpdateDetails();
  const shift = useShiftTable();
  const busy =
    kot.isPending ||
    change.isPending ||
    discountMutation.isPending ||
    tipMutation.isPending ||
    packingMutation.isPending ||
    bill.isPending ||
    settle.isPending ||
    cancel.isPending ||
    update.isPending ||
    shift.isPending;

  const order = orderId ? (orderQuery.data ?? null) : null;
  const menu = menuQuery.data;
  const type = order?.type ?? draftType;
  const live = !order || order.status === "OPEN" || order.status === "BILLED";
  const canAdd =
    !editBill &&
    live &&
    can("order:take") &&
    (order?.status !== "BILLED" || can("bill:edit"));
  const tables = floor.data?.tables ?? [];
  const draftTable = tables.find((t) => t.id === tableId);

  // Print once the receipt for the chosen bill or KOT is on the page; a paid bill then returns to the tables.
  useEffect(() => {
    if (!print) return;
    const id = window.setTimeout(() => {
      window.print();
      const leave = print.leave;
      setPrint(null);
      if (leave) router.push(base);
    }, 60);
    return () => window.clearTimeout(id);
  }, [print, router, base]);

  const needle = q.trim().toLowerCase();
  const items = useMemo(
    () =>
      (menu?.items ?? []).filter((i) =>
        needle
          ? i.name.toLowerCase().includes(needle) ||
            !!i.shortCode?.toLowerCase().includes(needle)
          : category === ALL ||
            (category === NONE ? !i.categoryId : i.categoryId === category),
      ),
    [menu, needle, category],
  );

  const tableArea = order?.area ?? draftTable?.area;
  const area = type === "DINE_IN" ? (tableArea ? menuAreaKey(tableArea) : undefined) : type.toLowerCase();
  const variantItem = menu?.items.find((item) => item.id === variantItemId);

  function addChoice(item: BillingMenu["items"][number], choice: ReturnType<typeof menuOptions>[number]) {
    const key = choice.id ? `${item.id}:${choice.id}` : item.id;
    setCart((prev) => {
      const found = prev.find((line) => line.key === key);
      if (!found) {
        return [...prev, { key, menuItemId: item.id, variantId: choice.id, name: choice.name, price: Number(choice.price), taxPercent: Number(item.taxPercent), qty: 1 }];
      }
      return prev.map((line) => line.key === key ? { ...line, qty: Math.min(999, round3(line.qty + 1)) } : line);
    });
    setVariantItemId(null);
  }

  function add(item: BillingMenu["items"][number]) {
    const options = menuOptions(item, area);
    if (options.length === 0) return notify("This item is unavailable for this order.", "error");
    if (options.length === 1) addChoice(item, options[0]);
    if (options.length > 1) setVariantItemId(item.id);
  }

  const sent = order?.items.filter((l) => !l.cancelled) ?? [];
  const newTotal = cart.reduce((s, c) => s + round2(c.price * c.qty), 0);
  const newCount = round3(cart.reduce((s, c) => s + c.qty, 0));
  const subtotal = Number(order?.subtotal ?? 0) + newTotal;
  const discount = Math.min(Number(order?.discount ?? 0), subtotal);
  // Same sums as the server: tax is each line's percent on its discounted amount, then the bill is rounded to the rupee.
  const packing = order ? Number(order.packingCharge) : Number(packingDraft || 0);
  const lineTax = sent.reduce((s, l) => s + (Number(l.price) * l.qty * Number(l.taxPercent)) / 100, 0) + cart.reduce((s, c) => s + (c.price * c.qty * c.taxPercent) / 100, 0);
  const tax = subtotal > 0 ? round2(lineTax * (1 - discount / subtotal)) : 0;
  const beforeRounding = subtotal - discount + packing + tax;
  const total = Math.round(beforeRounding);
  const roundOff = round2(total - beforeRounding);
  // A tip is collected on top of the bill: it is the only reason a payment may be more than the bill.
  const tip = order ? Number(order.tip) : Number(tipDraft || 0);
  const payable = total + tip;
  const partsPaid = PART_MODES.reduce((s, [k]) => s + Math.round(Number(parts[k] ?? 0) * 100), 0) / 100;
  const partsLeft = Math.round((payable - partsPaid) * 100) / 100;
  const count = round3(sent.reduce((s, l) => s + l.qty, 0) + newCount);

  /** Runs a step or a chain of steps; the first refusal stops the chain and is shown in the panel. */
  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };
  const latest = (id: string) =>
    client.fetchQuery({ ...orderQueryOptions(session, id), staleTime: 0 });

  /** Sends the new items. The first KOT creates the order; the address bar follows without reloading the screen. */
  const sendKot = async () => {
    if (!order && type === "DINE_IN" && !tableId)
      throw new Error("Choose a table for a dine-in order.");
    const firstKot = !orderId;
    const r = await kot.mutateAsync({
      orderId: orderId ?? undefined,
      type,
      tableId: orderId ? undefined : tableId || undefined,
      customerName: details.name,
      customerPhone: details.phone,
      persons: type === "DINE_IN" && details.persons ? Number(details.persons) : undefined,
      orderNote: details.note,
      items: cart.map((c) => ({ menuItemId: c.menuItemId, variantId: c.variantId, qty: c.qty, note: c.note })),
    });
    setCart([]);
    // A packing charge or tip typed before the order existed is saved on it now.
    if (firstKot && Number(packingDraft) > 0) {
      await packingMutation.mutateAsync({ orderId: r.data.orderId, packingCharge: packingDraft });
      setPackingDraft("");
    }
    if (firstKot && Number(tipDraft) > 0 && can("bill:settle")) {
      await tipMutation.mutateAsync({ orderId: r.data.orderId, tip: tipDraft });
      setTipDraft("");
    }
    if (!orderId) {
      setOrderId(r.data.orderId);
      window.history.replaceState(null, "", `${base}/order/${r.data.orderId}`);
    }
    return r.data;
  };
  const kotOnly = () =>
    run(async () => {
      await sendKot();
      if (mode === "captain") setSheet(false);
    });
  const kotAndPrint = () =>
    run(async () => {
      const r = await sendKot();
      const fresh = await latest(r.orderId);
      if (fresh) setPrint({ order: fresh, what: { kot: r.kotNo } });
      if (captain) setSheet(false);
    });
  /** Sends anything new, prints the bill and, with "It's paid" ticked, settles it in the chosen mode. */
  const printBill = (settleNow: boolean) =>
    run(async () => {
      // A part payment must cover the bill exactly, checked before anything is sent or printed.
      if (settleNow && payChoice === "part" && partsLeft !== 0)
        throw new Error(partsLeft > 0 ? `Part payments are ${money(partsLeft)} short of the bill.` : `Part payments are ${money(-partsLeft)} more than the bill.`);
      const id = cart.length ? (await sendKot()).orderId : orderId;
      if (!id) return;
      await bill.mutateAsync({ orderId: id });
      let fresh = await latest(id);
      if (settleNow && fresh) {
        await settle.mutateAsync({
          orderId: id,
          pay: payChoice === "part"
            ? { cash: parts.cash ?? "0", upi: parts.upi ?? "0", card: parts.card ?? "0", other: "0" }
            : { cash: "0", upi: "0", card: "0", other: "0", ...(payChoice === "unpaid" ? {} : { [payChoice]: (Number(fresh.total) + Number(fresh.tip)).toFixed(2) }) },
        });
        fresh = await latest(id);
      }
      if (fresh) setPrint({ order: fresh, what: "bill", leave: settleNow });
    });

  // Opened from the print button on a table: print the bill straight away, once.
  const autoPrinted = useRef(false);
  useEffect(() => {
    if (
      !autoPrint ||
      autoPrinted.current ||
      !order ||
      order.status === "CANCELLED"
    )
      return;
    autoPrinted.current = true;
    const settled = order.status === "SETTLED";
    // Deferred so the print starts after this render has settled.
    window.setTimeout(() => {
      if (settled) setPrint({ order, what: "bill" });
      else if (can("bill:generate")) void printBill(false);
    }, 0);
  });

  if (!menu)
    return (
      <ScreenState layout="order" captain={mode === "captain"}
        loading={menuQuery.isPending}
        error={menuQuery.error}
        onRetry={() => menuQuery.refetch()}
      />
    );
  if (orderId && !order) {
    if (orderQuery.isSuccess)
      return (
        <div className="mx-auto mt-16 max-w-sm px-4 text-center">
          <p className="font-medium">This order is not in this sub-outlet.</p>
          <Button asChild className="mt-4">
            <Link href={base}>Back To Tables</Link>
          </Button>
        </div>
      );
    return (
      <ScreenState layout="order" captain={mode === "captain"}
        loading={orderQuery.isPending}
        error={orderQuery.error}
        onRetry={() => orderQuery.refetch()}
      />
    );
  }

  const uncategorised =
    menu.items.some((i) => !i.categoryId) && menu.categories.length > 0;
  const categories = [
    ...menu.categories,
    ...(uncategorised ? [{ id: NONE, name: "Other" }] : []),
  ];
  const menuCategories = [{ id: ALL, name: "All items" }, ...categories];
  const visibleMenuGroups = categories.length
    ? categories.map((group) => ({
      ...group,
      items: items.filter((item) => (item.categoryId ?? NONE) === group.id),
    })).filter((group) => group.items.length > 0)
    : [{ id: ALL, name: "", items }];
  const title = order
    ? order.tableName
      ? `Table ${order.tableName}`
      : typeLabel[order.type]
    : type === "DINE_IN"
      ? draftTable
        ? `Table ${draftTable.name}`
        : "Dine In"
      : typeLabel[type];
  const busyTable = !order && type === "DINE_IN" ? draftTable?.order : null;
  const canBillNow = !!order || cart.length > 0;
  const hasLines = sent.length > 0 || cart.length > 0;

  function selectCategory(id: string) {
    setCategory(id);
    setQ("");
  }

  function setCartQuantity(key: string, qty: number) {
    setCart((previous) => qty > 0
      ? previous.map((line) => line.key === key ? { ...line, qty } : line)
      : previous.filter((line) => line.key !== key));
  }

  const editable = live && can("order:take");
  const info: Details = order ? { name: order.customerName ?? "", phone: order.customerPhone ?? "", persons: order.persons ? String(order.persons) : "", note: order.note ?? "" } : details;
  const tableName = order ? order.tableName : draftTable?.name;
  const toggle = (p: Panel) => { setError(""); setPanel(panel === p ? null : p); };
  /** Before the first KOT the details wait on this screen; after it they are saved on the order at once. */
  const saveDetails = (patch: Partial<Details>) => {
    if (!order) { setDetails({ ...details, ...patch }); setPanel(null); return; }
    void run(async () => { const next = { ...info, ...patch };
      await update.mutateAsync({ orderId: order.id, customerName: next.name, customerPhone: next.phone, persons: next.persons, note: next.note }); setPanel(null); });
  };
  const pickTable = (id: string) => {
    if (!order) { setTableId(id); setPanel(null); return; }
    if (id === order.tableId) return setPanel(null);
    void run(async () => { await shift.mutateAsync({ orderId: order.id, tableId: id }); setPanel(null); });
  };

  // "Not Paid" never settles, whatever the tick says.
  const settleNow = paid && payChoice !== "unpaid" && can("bill:settle");
  const showMore = more && live && mode === "pos" && can("bill:settle");

  const cartPanel = (
    <div className="relative flex h-full min-h-0 flex-col">
      {captain && (
        <div className="flex shrink-0 items-center gap-3 border-b px-3 py-2 sm:px-5">
          <Button type="button" variant="ghost" size="icon" onClick={() => setSheet(false)} aria-label="Back to menu"><ArrowLeft /></Button>
          <div>
            <h2 className="font-semibold">Review order</h2>
            <p className="text-sm text-muted-foreground">{title} · {count} {count === 1 ? "item" : "items"}</p>
          </div>
        </div>
      )}
      {/* New order at the counter: choose the order type first, like tabs on a POS. */}
      {!order && mode === "pos" && (
        <div className="grid shrink-0 grid-cols-3">
          {(["DINE_IN", "TAKEAWAY", "DELIVERY"] as const).map((t) => {
            const Icon = typeIcon[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => setDraftType(t)}
                aria-pressed={type === t}
                className={cn(
                  "flex items-center justify-center gap-2 border-b py-3 text-sm font-semibold transition-colors",
                  type === t
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-4" />
                {typeLabel[t]}
              </button>
            );
          })}
        </div>
      )}
      {/* Order details as buttons: each opens its editor right below. */}
      <div className="shrink-0 border-b">
        <div className="flex items-stretch">
          {type === "DINE_IN" && <Chip icon={TableIcon} active={panel === "table"} filled={!!tableName} value={tableName ?? undefined} disabled={!editable} onClick={() => toggle("table")}>{tableName ? `Table ${tableName}${order ? " · shift table" : ""}` : "Choose table"}</Chip>}
          <Chip icon={User} active={panel === "customer"} filled={!!(info.name || info.phone)} disabled={!editable} onClick={() => toggle("customer")}>{info.name || info.phone ? `Customer details: ${[info.name, info.phone].filter(Boolean).join(" · ")}` : "Customer details"}</Chip>
          {type === "DINE_IN" && <Chip icon={Users} active={panel === "persons"} filled={!!info.persons} value={info.persons || undefined} disabled={!editable} onClick={() => toggle("persons")}>{info.persons ? `No. of persons: ${info.persons}` : "No. of persons"}</Chip>}
          <Chip icon={NotepadText} active={panel === "note"} filled={!!info.note} disabled={!editable} onClick={() => toggle("note")}>{info.note ? `Order notes: ${info.note}` : "Order notes"}</Chip>
          {!captain && <button type="button" onClick={() => setSheet(false)} aria-label="Close order" className="ml-auto size-16 shrink-0 items-center justify-center text-muted-foreground hover:bg-muted max-lg:flex lg:hidden"><X className="size-5" /></button>}
        </div>
        {panel && editable && (
          <div className="border-t bg-muted/40 px-3 py-3">
            {panel === "table" && (
              <>
                <p className="mb-2 text-xs font-medium text-muted-foreground">{order ? "Shift this order to a free table" : "Choose a table"}</p>
                {tables.length === 0 && <p className="text-sm text-muted-foreground">No tables are set up for this sub-outlet.</p>}
                <div className="grid max-h-44 grid-cols-5 gap-1.5 overflow-y-auto">
                  {tables.map((t) => {
                    const current = t.id === (order?.tableId ?? tableId);
                    return <Tip key={t.id} label={t.area}><Button type="button" variant={current ? "default" : "outline"} disabled={busy || (!!t.order && !current)} onClick={() => pickTable(t.id)} className="px-1 font-semibold shadow-none disabled:bg-amber-50 disabled:text-muted-foreground dark:disabled:bg-amber-400/12">{t.name}</Button></Tip>;
                  })}
                </div>
              </>
            )}
            {panel === "customer" && <CustomerForm initial={info} pending={update.isPending} onSave={(v) => saveDetails(v)} />}
            {panel === "persons" && <PersonsForm initial={info.persons} pending={update.isPending} onSave={(persons) => saveDetails({ persons })} />}
            {panel === "note" && <NoteForm initial={info.note} pending={update.isPending} onSave={(note) => saveDetails({ note })} />}
          </div>
        )}
        {order && (
          <div className="flex items-center gap-2 border-t px-4 py-1.5 text-xs text-muted-foreground">
            <span className="mr-auto truncate">Order #{order.orderNo}{order.items.length > 0 && ` · KOT ${[...new Set(order.items.map((l) => l.kotNo))].join(", ")}`} · {typeLabel[type]} · by {order.createdByName}</span>
            <Badge variant={statusBadge[order.status][1]}>{statusBadge[order.status][0]}</Badge>
          </div>
        )}
      </div>

      {/* More payment options take over the whole items box while open. */}
      {showMore && (
        <div className="absolute inset-0 z-10 flex flex-col gap-4 overflow-y-auto bg-background px-4 py-3">
          <div className="flex items-center justify-between">
            <p className="font-semibold">More Payment Options</p>
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => setMore(false)} aria-label="Close payment options" className="text-muted-foreground"><X className="size-5" /></Button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {([["unpaid", "Not Paid"], ["card", "Card"], ["part", "Part"], ["other", "Other"]] as const).map(([k, label]) => <PayButton key={k} large active={payChoice === k} onClick={() => { setError(""); setPayChoice(k); if (k === "unpaid") setPaid(false); }}>{label}</PayButton>)}
          </div>
          {payChoice === "part" && (
            <form className="space-y-3 rounded-lg border bg-muted/40 p-3" onSubmit={(e) => {
              e.preventDefault();
              const next = { ...parts };
              if (Number(partAmount) > 0) next[partMode] = Number(partAmount).toFixed(2); else delete next[partMode];
              const sum = PART_MODES.reduce((t, [k]) => t + Math.round(Number(next[k] ?? 0) * 100), 0) / 100;
              if (sum > payable) return setError(`Part payments cannot be more than ${money(payable)}${tip > 0 ? " (bill + tip)" : ". Add a tip if the customer is paying extra"}.`);
              setError(""); setParts(next); setPartAmount("");
            }}>
              <div className="grid grid-cols-3 gap-2">
                {PART_MODES.map(([k, label]) => <PayButton key={k} active={partMode === k} onClick={() => { setPartMode(k); setPartAmount(parts[k] ?? ""); }}>{label}{parts[k] && ` · ${money(parts[k]!)}`}</PayButton>)}
              </div>
              <div className="flex gap-2">
                <Input value={partAmount} onChange={(e) => setPartAmount(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder={`Amount in ${PART_MODES.find(([k]) => k === partMode)![1]}`} aria-label="Part payment amount" className="bg-background" />
                <Button variant="outline">Add</Button>
              </div>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between text-muted-foreground"><dt>To settle{tip > 0 && " (bill + tip)"}</dt><dd className="tabular-nums">{money(payable)}</dd></div>
                <div className="flex justify-between text-muted-foreground"><dt>Added</dt><dd className="tabular-nums">{money(partsPaid)}</dd></div>
                <div className={cn("flex justify-between font-semibold", partsLeft === 0 ? "text-emerald-700" : "text-amber-700")}><dt>{partsLeft < 0 ? "Over the amount" : "Still to collect"}</dt><dd className="tabular-nums">{money(Math.abs(partsLeft))}</dd></div>
              </dl>
            </form>
          )}
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="mt-auto flex justify-end gap-2 border-t pt-3">
            <Button onClick={() => setMore(false)}>Done</Button>
          </div>
        </div>
      )}
      {overlay === "discount" && order && (
        <DiscountPanel subtotal={Number(order.subtotal)} current={Number(order.discount)} pending={discountMutation.isPending} error={error}
          onCancel={() => { setError(""); setOverlay(null); }}
          onSave={(amount) => run(async () => { await discountMutation.mutateAsync({ orderId: order.id, discount: amount }); setOverlay(null); })} />
      )}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
        {busyTable && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/12 dark:text-amber-200">
            This table already has a running order.{" "}
            <Link
              className="font-medium underline"
              href={`${base}/order/${busyTable.id}`}
            >
              Open order #{busyTable.orderNo}
            </Link>
          </p>
        )}
        {!editable && info.note && <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Note: {info.note}</p>}

        {hasLines && !captain && (
          <div className="-mx-4 mb-0 flex items-center gap-2 border-b px-4 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span className="min-w-0 flex-1">Items</span>
            <span className="w-32 shrink-0 text-center">Qty</span>
            <span className="w-20 shrink-0 text-right">Price</span>
          </div>
        )}

        {cart.length > 0 && (
          <div>
            <ul className={captain ? "space-y-2" : "-mx-4 divide-y border-b"}>
              {cart.map((c) => (
                <li
                  key={c.key}
                  className={captain ? "rounded-xl border bg-card px-3 py-3 sm:px-4" : "px-4 py-2"}
                >
                  <div className={cn("flex items-center gap-2", captain && "flex-wrap sm:flex-nowrap")}>
                  <Button variant="destructive" size="icon-xs" type="button" aria-label={`Clear ${c.name}`} disabled={busy} onClick={() => { setError(""); setCart((prev) => prev.filter((x) => x.key !== c.key)); }} className="shrink-0 bg-red-600 hover:bg-red-700"><X className="size-3" strokeWidth={3} /></Button>
                  <span className={cn("min-w-0 flex-1", captain && "max-sm:basis-[70%]")}>
                    {captain ? (
                      <>
                        <span className="block text-sm font-medium">{c.name}</span>
                        <button type="button" className="mt-1 block text-xs font-medium text-primary hover:underline" onClick={() => setNoteFor(noteFor === c.key ? null : c.key)}>{c.note ? "Edit note" : "Add note"}</button>
                      </>
                    ) : (
                      <button type="button" title="Add a note for this item" onClick={() => setNoteFor(noteFor === c.key ? null : c.key)} className="block max-w-full truncate text-left text-sm font-medium underline decoration-muted-foreground/60 underline-offset-2 hover:decoration-foreground">{c.name}</button>
                    )}
                    {c.note && noteFor !== c.key && <span className="block truncate text-[11px] leading-tight text-muted-foreground">[{c.note}]</span>}
                  </span>
                  <QtyField live label={`Quantity of ${c.name}`} qty={c.qty} onRemove={() => setCartQuantity(c.key, 0)} onCommit={(qty) => setCartQuantity(c.key, qty)} />
                  <span className="w-20 shrink-0 text-right tabular-nums">
                    <span className="block text-sm font-medium">{money(round2(c.price * c.qty))}</span>
                    <span className="block text-[11px] leading-tight text-muted-foreground/80">{money(c.price)}</span>
                  </span>
                  </div>
                  {noteFor === c.key && <ItemNote name={c.name} initial={c.note ?? ""} onCancel={() => setNoteFor(null)} onSave={(note) => { setCart((prev) => prev.map((x) => (x.key === c.key ? { ...x, note: note || undefined } : x))); setNoteFor(null); }} />}
                </li>
              ))}
            </ul>
          </div>
        )}

        {order &&
          [...new Set(order.items.map((l) => l.kotNo))].map((kotNo) => (
            <div key={kotNo}>
              <div className="mb-1.5 flex items-center justify-between pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  KOT {kotNo}
                </p>
                <button
                  type="button"
                  onClick={() => setPrint({ order, what: { kot: kotNo } })}
                  className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <Printer className="size-3" />
                  Print KOT
                </button>
              </div>
              <ul className={captain ? "space-y-2" : "-mx-4 divide-y border-b"}>
                {order.items
                  .filter((l) => l.kotNo === kotNo)
                  .map((l) => (
                    <li
                      key={l.id}
                      className={cn(
                        "flex items-center gap-2 px-4 py-2",
                        captain && "flex-wrap rounded-xl border bg-card max-sm:[&>span:first-of-type]:basis-3/4",
                        l.cancelled && "text-muted-foreground line-through",
                      )}
                    >
                      {live && !editBill && can("bill:edit") && !l.cancelled && <Button variant="destructive" size="icon-xs" type="button" aria-label={`Clear ${l.name}`} disabled={busy} onClick={() => run(async () => { await change.mutateAsync({ orderId: order.id, itemId: l.id, qty: 0 }); })} className="shrink-0 bg-red-600 hover:bg-red-700"><X className="size-3" strokeWidth={3} /></Button>}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {l.name}
                        </span>
                        {l.note && <span className="block truncate text-[11px] leading-tight text-muted-foreground">[{l.note}]</span>}
                      </span>
                      {live && !editBill && can("bill:edit") && !l.cancelled ? (
                        <QtyField label={`Quantity of ${l.name}`} qty={l.qty} disabled={busy} onRemove={() => run(async () => { await change.mutateAsync({ orderId: order.id, itemId: l.id, qty: 0 }); })} onCommit={(qty) => run(async () => { await change.mutateAsync({ orderId: order.id, itemId: l.id, qty }); })} />
                      ) : (
                        <span className="w-32 shrink-0 text-center text-sm tabular-nums">× {l.qty}</span>
                      )}
                      <span className="w-20 shrink-0 text-right tabular-nums">
                        <span className="block text-sm font-medium">{l.cancelled ? "—" : money(l.amount)}</span>
                        <span className="block text-[11px] leading-tight text-muted-foreground/80">{money(l.price)}</span>
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}

        {count === 0 && (
          <div className="py-10 text-center">
            <UtensilsCrossed className="mx-auto size-8 text-muted-foreground/50" />
            <p className="mt-2 font-medium">No item selected</p>
            <p className="text-sm text-muted-foreground">
              {canAdd
                ? "Tap items on the menu to add them."
                : "Nothing on this order."}
            </p>
          </div>
        )}
        {order?.status === "CANCELLED" && order.cancelReason && (
          <ErrorNote>Cancelled: {order.cancelReason}</ErrorNote>
        )}
      </div>

      <div className="relative shrink-0 space-y-3 border-t bg-background px-4 py-3">
        {editBill && order?.status === "SETTLED" && can("bill:edit") ? (
          <PaidBillEdit order={order} onDone={() => router.push(`${base}/bills`)} />
        ) : (
          <>
        {/* Small handle on the border: discount and tip live behind it. */}
        {live && (
          <button type="button" onClick={() => { setError(""); setExtras(!extras); }} aria-expanded={extras} aria-label={extras ? "Hide discount and tip" : "Add discount or tip"} className="absolute left-1/2 top-0 flex h-5 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border bg-background text-muted-foreground hover:text-foreground">
            <Triangle className={cn("size-2.5 fill-current transition-transform", extras && "rotate-180")} />
          </button>
        )}
        {extras && live && (
          <div className="max-h-[45vh] space-y-2 overflow-y-auto border-b pb-3 text-sm">
            <Row label={`Subtotal (${count} item${count === 1 ? "" : "s"})`}><span className="tabular-nums">{money(subtotal)}</span></Row>
            <Row label="Discount">
              <Button size="sm" variant="outline" className="min-w-28 justify-end tabular-nums" disabled={!order || !can("bill:discount")} title={!order ? "Send the first KOT, then add a discount" : undefined} onClick={() => { setError(""); setOverlay("discount"); }}>
                {discount > 0 ? `− ${money(discount)}` : "Add"}
              </Button>
            </Row>
            <Row label="Packing charge (₹)">
              {canAdd ? <AmountField key={`p${packing}`} label="Packing charge" initial={packing > 0 ? String(packing) : ""} disabled={busy} onCommit={(v) => {
                if (!order) return setPackingDraft(v);
                void run(async () => { await packingMutation.mutateAsync({ orderId: order.id, packingCharge: v || "0" }); });
              }} /> : <span className="tabular-nums">{money(packing)}</span>}
            </Row>
            <Row label="Tax"><span className="tabular-nums">{money(tax)}</span></Row>
            <Row label="Round off"><span className="tabular-nums">{roundOff === 0 ? money(0) : `${roundOff > 0 ? "+" : "−"} ${money(Math.abs(roundOff))}`}</span></Row>
            {can("bill:settle") && (
              <>
                <Row label="Tip (₹)">
                  <AmountField key={`t${tip}`} label="Tip" initial={tip > 0 ? String(tip) : ""} disabled={busy} onCommit={(v) => {
                    if (!order) return setTipDraft(v);
                    void run(async () => { await tipMutation.mutateAsync({ orderId: order.id, tip: v || "0" }); });
                  }} />
                </Row>
                {mode === "pos" && payChoice === "cash" && (
                  <>
                    <Row label="Customer paid (₹)"><Input value={customerPaid} onChange={(e) => setCustomerPaid(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="0" aria-label="Customer paid" className="h-8 w-28 text-right" /></Row>
                    <Row label={Number(customerPaid) > 0 && Number(customerPaid) < payable ? "Still to collect" : "Return to customer"}>
                      <span className={cn("font-semibold tabular-nums", Number(customerPaid) > 0 && Number(customerPaid) < payable ? "text-amber-700" : "text-emerald-700")}>{Number(customerPaid) > 0 ? money(Math.abs(round2(Number(customerPaid) - payable))) : "—"}</span>
                    </Row>
                  </>
                )}
              </>
            )}
          </div>
        )}
        <dl className="space-y-1 text-sm">
          {tip > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <dt>Tip + {money(tip)}</dt>
              <dd className="tabular-nums">Bill {money(total)}</dd>
            </div>
          )}
          <div className="flex justify-between text-lg font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{money(payable)}</dd>
          </div>
          {order?.status === "SETTLED" && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <dt>Paid</dt>
              <dd>
                {MODES.filter(([k]) => Number(order[k]) > 0)
                  .map(([k, label]) => `${label} ${money(order[k])}`)
                  .join(" · ")}
              </dd>
            </div>
          )}
        </dl>
        {error && !dialog && !showMore && !overlay && <ErrorNote>{error}</ErrorNote>}

        {live && mode === "pos" && (
          <>
            {can("bill:settle") && (
              <div className="space-y-2">
                <div className="-mx-4 grid grid-cols-3 divide-x border-y">
                  <PayButton segment active={payChoice === "cash"} onClick={() => setPayChoice("cash")}>Cash</PayButton>
                  <PayButton segment active={payChoice === "upi"} onClick={() => setPayChoice("upi")}>UPI</PayButton>
                  <PayButton segment active={more || payChoice === "card" || payChoice === "part" || payChoice === "other" || payChoice === "unpaid"} onClick={() => { setError(""); setMore(!more); }}>{payChoice === "card" ? "More · Card" : payChoice === "part" ? "More · Part" : payChoice === "other" ? "More · Other" : payChoice === "unpaid" ? "More · Not Paid" : "More"}</PayButton>
                </div>
                <label className="flex cursor-pointer items-center justify-center gap-2 text-sm">
                  <input type="checkbox" checked={paid && payChoice !== "unpaid"} disabled={payChoice === "unpaid"} onChange={(e) => setPaid(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                  It&apos;s Paid
                </label>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              {can("bill:generate") && (
                <Button
                  className="col-span-3 sm:col-span-1"
                  disabled={busy || !canBillNow || !hasLines}
                  onClick={() => printBill(settleNow)}
                >
                  {bill.isPending || settle.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Printer />
                  )}
                  {settleNow
                    ? "Print & Settle"
                    : order?.status === "BILLED" && !cart.length
                      ? "Reprint Bill"
                      : "Print Bill"}
                </Button>
              )}
              {canAdd && (
                <Button
                  variant="outline"
                  disabled={busy || cart.length === 0}
                  onClick={kotAndPrint}
                >
                  <Printer />
                  KOT &amp; Print
                </Button>
              )}
              {canAdd && (
                <Button
                  variant="outline"
                  disabled={busy || cart.length === 0}
                  onClick={kotOnly}
                >
                  {kot.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Send />
                  )}
                  KOT{newCount > 0 && ` (${newCount})`}
                </Button>
              )}
            </div>
            {order && can("bill:cancel") && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-red-600 hover:bg-red-50 hover:text-red-700"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setDialog("cancel");
                }}
              >
                <Ban />
                Cancel Order
              </Button>
            )}
          </>
        )}

        {live && mode === "captain" && (
          <div className="grid grid-cols-2 gap-2">
            {canAdd && cart.length > 0 && (
              <label className="col-span-2 flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={printKot} disabled={busy} onChange={(event) => setPrintKot(event.target.checked)} className="size-4 accent-primary" />
                Print kitchen ticket
              </label>
            )}
            {canAdd && (
              <Button
                size="lg"
                className="col-span-2"
                disabled={busy || cart.length === 0}
                onClick={printKot ? kotAndPrint : kotOnly}
              >
                {kot.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Send />
                )}
                Send to kitchen
              </Button>
            )}
            {order && can("bill:generate") && (
              <Button
                size="lg"
                variant="outline"
                disabled={busy || cart.length > 0 || sent.length === 0}
                onClick={() => printBill(false)}
              >
                <Printer />
                {order.status === "BILLED" ? "Reprint Bill" : "Print Bill"}
              </Button>
            )}
            {order && can("bill:settle") && (
              <Button
                size="lg"
                variant="outline"
                className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:border-emerald-400/60 dark:text-emerald-300 dark:hover:bg-emerald-400/15 dark:hover:text-emerald-200"
                disabled={busy || cart.length > 0 || sent.length === 0}
                onClick={() => {
                  setError("");
                  setDialog("settle");
                }}
              >
                <Wallet />
                Settle
              </Button>
            )}
            {order && can("bill:cancel") && (
              <Button
                variant="ghost"
                className="col-span-2 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-300 dark:hover:bg-red-400/15 dark:hover:text-red-200"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setDialog("cancel");
                }}
              >
                <Ban />
                Cancel Order
              </Button>
            )}
          </div>
        )}

        {!live && order && (
          <div className="grid grid-cols-2 gap-2">
            {order.status === "SETTLED" && (
              <Button
                variant="outline"
                onClick={() => setPrint({ order, what: "bill" })}
              >
                <Printer />
                Reprint Bill
              </Button>
            )}
            <Button
              asChild
              className={cn(order.status !== "SETTLED" && "col-span-2")}
            >
              <Link href={base}>Back To Tables</Link>
            </Button>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", !captain && "lg:h-[calc(100dvh-3.5rem)] lg:flex-row")}>
      {captain ? (
        <section inert={sheet || categoryPicker} className="mx-auto w-full max-w-6xl flex-1 px-3 pb-32 sm:px-5">
          <div className="sticky top-14 z-10 space-y-2 border-b bg-background py-3">
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="icon" aria-label="Back to tables"><Link href={base}><ArrowLeft /></Link></Button>
              <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
              {categories.length > 0 && (
                <Button type="button" variant="outline" onClick={() => setCategoryPicker(true)}>
                  <List /> Categories
                </Button>
              )}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(event) => setQ(event.target.value)} type="search" aria-label="Search menu" placeholder="Search menu" className="h-10 rounded-xl bg-card pl-9" />
            </div>
          </div>
          {items.length === 0 && (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {menu.items.length === 0 ? "This sub-outlet's menu is empty. Add menu items in the dashboard." : "No items match."}
            </p>
          )}
          {visibleMenuGroups.map((group) => (
            <section key={group.id} className="mt-4">
              {group.name && <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{group.name}</h2>}
              <div className="grid grid-cols-2 gap-2.5 min-[440px]:grid-cols-3 min-[560px]:grid-cols-4 xl:grid-cols-5">
                {group.items.map((item) => {
                  const lines = cart.filter((line) => line.menuItemId === item.id);
                  const qty = round3(lines.reduce((sum, line) => sum + line.qty, 0));
                  const choices = menuOptions(item, area);
                  const price = choices.length ? Math.min(...choices.map((choice) => Number(choice.price))) : null;
                  return (
                    <div key={item.id} className={cn("flex min-h-28 flex-col rounded-xl border bg-card p-2.5 sm:p-3", qty > 0 && "border-primary bg-primary/10")}>
                      <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                        <span>{price === null ? "Unavailable" : `${choices.length > 1 ? "From " : ""}${money(price)}`}</span>
                        {item.details.dietary && (
                          <span aria-label={item.details.dietary} title={item.details.dietary} role="img" className={cn(
                            "grid size-4 shrink-0 place-items-center rounded-sm border",
                            item.details.dietary === "Veg" ? "text-emerald-700 dark:text-emerald-300" : item.details.dietary === "Egg" ? "text-amber-700 dark:text-amber-300" : "text-red-700 dark:text-red-300",
                          )}>
                            <span className="size-1.5 rounded-full bg-current" />
                          </span>
                        )}
                      </div>
                      <p className="mt-1 mb-2 wrap-break-word text-sm font-semibold leading-snug">{item.name}</p>
                      <div className={cn("mt-auto flex self-end items-center gap-1 rounded-lg", qty > 0 && "bg-primary/10")}>
                        {lines.length === 1 && (
                          <Button type="button" variant="ghost" size="icon" aria-label={`Remove one ${item.name}`} disabled={!canAdd || busy}
                            onClick={() => setCartQuantity(lines[0].key, round3(Math.max(0, lines[0].qty - 1)))}><Minus /></Button>
                        )}
                        {qty > 0 && <span className="min-w-4 text-center text-sm font-semibold tabular-nums" aria-label={`Selected quantity: ${qty}`}>{qty}</span>}
                        <Button type="button" variant={qty > 0 ? "ghost" : "outline"} size="icon" className="text-primary" aria-label={`Add ${item.name}`}
                          disabled={!canAdd || busy || price === null} onClick={() => add(item)}><Plus /></Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </section>
      ) : (
      <section className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label="Categories"
            className="no-scrollbar flex shrink-0 divide-x overflow-x-auto overflow-y-hidden border-b bg-background max-md:order-2 md:w-44 md:flex-col md:divide-x-0 md:divide-y md:overflow-y-auto md:border-b-0 md:border-r lg:w-52"
          >
            {menuCategories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectCategory(c.id)}
                aria-current={category === c.id && !needle ? "true" : undefined}
                className={cn(
                  "shrink-0 px-4 py-2.5 text-left text-sm font-medium transition-colors md:py-3 md:last:border-b",
                  category === c.id && !needle
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {c.name}
              </button>
            ))}
          </nav>
        {/* On phones these two sit straight in the column, so the search bar stays above the categories strip. */}
        <div className="contents md:flex md:min-h-0 md:min-w-0 md:flex-1 md:flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b bg-background px-3 py-2.5 max-md:order-1 sm:px-4">
          <p className="shrink-0 font-semibold lg:hidden">{title}</p>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search item"
              className="pl-9"
            />
          </div>
          {/* Counter shortcut: type a short code and press Enter to add that item. */}
          {mode === "pos" && (
            <form
              className="hidden min-w-0 flex-1 lg:block"
              onSubmit={(e) => {
                e.preventDefault();
                const found = menu.items.find(
                  (i) =>
                    i.shortCode?.toLowerCase() === code.trim().toLowerCase(),
                );
                if (!found)
                  return notify(`No item with short code "${code.trim()}".`);
                if (canAdd) add(found);
                setCode("");
              }}
            >
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Short code"
                aria-label="Add item by short code"
                className="w-full"
              />
            </form>
          )}
        </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-24 max-md:order-3 sm:p-4 lg:pb-4">
            {items.length === 0 && (
              <p className="py-16 text-center text-sm text-muted-foreground">
                {menu.items.length === 0
                  ? "This sub-outlet's menu is empty. Add menu items in the dashboard."
                  : "No items match."}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {items.map((i) => {
                const available = menuOptions(i, area).length > 0;
                const qty = round3(cart.reduce((sum, line) => line.menuItemId === i.id ? sum + line.qty : sum, 0));
                return (
                  <button
                    key={i.id}
                    type="button"
                    disabled={!canAdd || !available}
                    onClick={() => add(i)}
                    className={cn(
                      "relative flex min-h-20 flex-col items-start justify-center rounded-xl border-2 bg-card p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                      mode === "pos" &&
                        "rounded-lg border-l-4 border-l-emerald-500",
                      "border-border hover:border-primary/50 active:bg-muted",
                      qty > 0 && "max-md:bg-primary/10 max-md:pr-10 max-md:ring-2 max-md:ring-primary max-md:ring-inset",
                    )}
                  >
                    <span className="line-clamp-2 text-sm font-medium leading-snug">
                      {i.name}
                    </span>
                    {!available && <span className="mt-1 text-xs text-muted-foreground">Unavailable</span>}
                    {qty > 0 && (
                      <span className="absolute right-1.5 top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold tabular-nums text-primary-foreground md:hidden">
                        <span className="sr-only">Selected quantity </span>
                        {qty}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      )}

      {/* Order: a side column on wide screens, a bottom sheet on phones and tablets */}
      {!captain && <aside className="hidden w-[33rem] shrink-0 border-l bg-background lg:block">
        {cartPanel}
      </aside>}
      {captain ? (
        <div inert={sheet || categoryPicker} className="fixed inset-x-0 bottom-0 z-20 border-t bg-background">
          <div className="mx-auto max-w-6xl space-y-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>{count} {count === 1 ? "item" : "items"}</span>
              <span className="font-semibold text-foreground tabular-nums">{money(total)}</span>
            </div>
            <Button type="button" size="lg" className="w-full" onClick={() => setSheet(true)}><ReceiptText /> View order</Button>
          </div>
        </div>
      ) : <button
        type="button"
        onClick={() => setSheet(true)}
        className="fixed inset-x-3 bottom-3 z-20 flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground shadow-lg lg:hidden"
      >
        <ReceiptText className="size-5" />
        <span className="mr-auto text-sm font-medium">
          {count} item{count === 1 ? "" : "s"}
          {newCount > 0 && ` · ${newCount} new`}
        </span>
        <span className="font-semibold tabular-nums">{money(total)}</span>
        <ChevronUp className="size-5" />
      </button>}
      {sheet && (
        <div role={captain ? "dialog" : undefined} aria-modal={captain ? true : undefined} aria-label={captain ? "Review order" : undefined} className={cn("fixed inset-0 z-40 flex flex-col bg-background", !captain && "lg:hidden")}>
          {cartPanel}
        </div>
      )}

      {captain && categoryPicker && (
        <Modal title="Menu categories" onClose={() => setCategoryPicker(false)}>
          <div className="max-h-[60dvh] divide-y overflow-y-auto rounded-xl border bg-card">
            {menuCategories.map((group) => (
              <button key={group.id} type="button" aria-current={category === group.id && !needle ? "true" : undefined}
                className="block min-h-11 w-full px-3 py-2 text-left text-sm font-medium hover:bg-accent aria-[current=true]:text-primary"
                onClick={() => { selectCategory(group.id); setCategoryPicker(false); window.scrollTo(0, 0); }}>
                {group.name}
              </button>
            ))}
          </div>
        </Modal>
      )}

      {variantItem && (
        <Modal title={variantItem.name} onClose={() => setVariantItemId(null)}>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto">
            {menuOptions(variantItem, area).map((choice) => (
              <Button key={choice.id ?? "base"} type="button" variant="outline" className="flex w-full justify-between gap-3" disabled={!canAdd} onClick={() => addChoice(variantItem, choice)}>
                <span>{choice.name}</span><span>{money(Number(choice.price))}</span>
              </Button>
            ))}
          </div>
        </Modal>
      )}

      {dialog === "settle" && order && (
        <SettleDialog
          total={Number(order.total) + Number(order.tip)}
          pending={settle.isPending}
          error={error}
          onClose={() => setDialog(null)}
          onSettle={(pay) =>
            run(async () => {
              await settle.mutateAsync({ orderId: order.id, pay });
              router.push(base);
            })
          }
        />
      )}
      {dialog === "cancel" && order && (
        <TextDialog
          title={`Cancel order #${order.orderNo}?`}
          label="Reason"
          placeholder="Customer left, wrong table…"
          action="Cancel order"
          destructive
          pending={cancel.isPending}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(reason) =>
            run(async () => {
              await cancel.mutateAsync({ orderId: order.id, reason });
              router.push(base);
            })
          }
        />
      )}
      {print && (
        <Receipt
          order={print.order}
          what={print.what}
          outletName={outletName}
          subOutletName={subOutlet.name}
        />
      )}
    </div>
  );
}

/**
 * Correcting a paid bill, in the bill panel: every amount of the bill is shown, but only the
 * discount and the way it was paid can change. The items stay as they were billed.
 */
function PaidBillEdit({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const { can } = useBilling();
  const edit = useEditBill();
  const used = MODES.filter(([k]) => Number(order[k]) > 0).map(([k]) => k);
  const [discount, setDiscount] = useState(Number(order.discount) > 0 ? Number(order.discount).toFixed(2) : "");
  const [payMode, setPayMode] = useState<PayMode | "part">(used.length === 1 ? used[0] : "part");
  const [split, setSplit] = useState<Pay>({ cash: "", upi: "", card: "", other: "", ...Object.fromEntries(used.map((k) => [k, Number(order[k]).toFixed(2)])) });

  // Same sums as the server: tax shrinks with the discount, then the bill is rounded to the rupee.
  const lines = order.items.filter((l) => !l.cancelled);
  const count = round3(lines.reduce((n, l) => n + l.qty, 0));
  const subtotal = Number(order.subtotal);
  const typed = Number(discount || 0);
  const tooMuch = typed > subtotal;
  const disc = Math.min(typed, subtotal);
  const lineTax = lines.reduce((t, l) => t + (Number(l.price) * l.qty * Number(l.taxPercent)) / 100, 0);
  const tax = subtotal > 0 ? round2(lineTax * (1 - disc / subtotal)) : 0;
  const packing = Number(order.packingCharge);
  const before = subtotal - disc + packing + tax;
  const total = Math.round(before);
  const roundOff = round2(total - before);
  const tip = Number(order.tip);
  const payable = total + tip;
  const assigned = MODES.reduce((n, [k]) => n + Math.round(Number(split[k] || 0) * 100), 0) / 100;
  const left = round2(payable - assigned);
  const blocked = tooMuch || (payMode === "part" && left !== 0);

  const save = () => {
    const pay: Pay = payMode === "part"
      ? { cash: split.cash || "0", upi: split.upi || "0", card: split.card || "0", other: split.other || "0" }
      : { cash: "0", upi: "0", card: "0", other: "0", [payMode]: payable.toFixed(2) };
    edit.mutate({ orderId: order.id, discount: disc.toFixed(2), pay }, { onSuccess: onDone });
  };

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!blocked) save(); }}>
      <p className="text-sm font-semibold">Edit Bill #{order.orderNo}</p>
      <div className="max-h-[40vh] space-y-2 overflow-y-auto text-sm">
        <Row label={`Subtotal (${count} item${count === 1 ? "" : "s"})`}><span className="tabular-nums">{money(subtotal)}</span></Row>
        <Row label="Discount (₹)"><Input value={discount} disabled={!can("bill:discount") || edit.isPending} onChange={(e) => setDiscount(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="0" aria-label="Discount" className="h-8 w-28 text-right" /></Row>
        <Row label="Packing charge"><span className="tabular-nums">{money(packing)}</span></Row>
        <Row label="Tax"><span className="tabular-nums">{money(tax)}</span></Row>
        <Row label="Round off"><span className="tabular-nums">{roundOff === 0 ? money(0) : `${roundOff > 0 ? "+" : "−"} ${money(Math.abs(roundOff))}`}</span></Row>
        {tip > 0 && <Row label="Tip"><span className="tabular-nums">{money(tip)}</span></Row>}
      </div>
      <div className="flex justify-between border-t pt-2 text-lg font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{money(payable)}</span>
      </div>
      {tooMuch && <ErrorNote>The discount can&apos;t be more than the bill amount ({money(subtotal)}).</ErrorNote>}
      <div className="grid grid-cols-5 gap-1.5">
        {[...MODES, ["part", "Part"] as const].map(([k, label]) => <PayButton key={k} active={payMode === k} onClick={() => setPayMode(k)}>{label}</PayButton>)}
      </div>
      {payMode === "part" && (
        <>
          <div className="grid grid-cols-4 gap-2">
            {MODES.map(([k, label]) => (
              <label key={k} className="text-xs font-medium text-muted-foreground">
                {label} (₹)
                <Input className="mt-1 h-8" inputMode="decimal" placeholder="0" value={split[k]} onChange={(e) => setSplit({ ...split, [k]: e.target.value.replace(/[^0-9.]/g, "") })} />
              </label>
            ))}
          </div>
          <p className={cn("text-sm", left === 0 ? "text-muted-foreground" : "font-medium text-red-600 dark:text-red-300")}>
            {left === 0 ? "Payments match the bill." : left > 0 ? `${money(left)} still to assign.` : `${money(-left)} more than the bill.`}
          </p>
        </>
      )}
      {edit.error && <ErrorNote>{edit.error.message}</ErrorNote>}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button disabled={blocked || edit.isPending}>{edit.isPending && <Loader2 className="animate-spin" />}Save</Button>
      </div>
    </form>
  );
}

/** A single standing table: a top on one centre leg with a foot. Drawn to sit with the lucide icons. */
function TableIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="3" y="6" width="18" height="3" rx="1" />
      <path d="M12 9v10" />
      <path d="M8 19h8" />
    </svg>
  );
}

/** Icon-only square cell, flush in the strip and divided from the next by a border; the value it holds is in its tooltip and it is tinted once filled in. */
function Chip({ icon: Icon, active, filled, disabled, value, onClick, children }: { icon: React.ComponentType<{ className?: string }>; active: boolean; filled: boolean; disabled?: boolean; /** Shown small under the icon once saved, e.g. the table number. */ value?: string; onClick: () => void; children: string }) {
  return (
    <Tip label={children}>
    <button type="button" aria-label={children} aria-expanded={active} disabled={disabled} onClick={onClick}
      className={cn("flex size-16 shrink-0 flex-col items-center justify-center gap-0.5 border-r transition-colors disabled:opacity-60", active ? "bg-primary text-primary-foreground" : filled ? "bg-primary/10 text-primary hover:bg-primary/15" : "text-foreground hover:bg-muted")}>
      <Icon className="size-5" />
      {value && <span className="max-w-14 truncate text-[11px] font-semibold leading-none tabular-nums">{value}</span>}
    </button>
    </Tip>
  );
}

function CustomerForm({ initial, pending, onSave }: { initial: Details; pending: boolean; onSave: (v: { name: string; phone: string }) => void }) {
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onSave({ name, phone }); }}>
      <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer name" aria-label="Customer name" maxLength={120} className="bg-background" />
      <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" aria-label="Customer phone" inputMode="tel" maxLength={20} className="bg-background" />
      <Button disabled={pending}>Save</Button>
    </form>
  );
}

function PersonsForm({ initial, pending, onSave }: { initial: string; pending: boolean; onSave: (persons: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onSave(value); }}>
      <Input autoFocus value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="No. of persons" aria-label="Number of persons" inputMode="numeric" className="bg-background" />
      <Button disabled={pending}>Save</Button>
    </form>
  );
}

function NoteForm({ initial, pending, onSave }: { initial: string; pending: boolean; onSave: (note: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); onSave(value); }}>
      <textarea autoFocus value={value} onChange={(e) => setValue(e.target.value)} maxLength={300} rows={2} placeholder="Order note: less spicy, birthday, allergy…" aria-label="Order note" className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30" />
      <div className="flex justify-end"><Button disabled={pending}>Save</Button></div>
    </form>
  );
}

function PayButton({ active, large, segment, onClick, children }: { active: boolean; large?: boolean; segment?: boolean; onClick: () => void; children: React.ReactNode }) {
  // A segment is one third of a full-width bar: no box of its own, the bar draws the lines.
  if (segment) return <button type="button" aria-pressed={active} onClick={onClick} className={cn("truncate px-1 py-2.5 text-sm font-semibold transition-colors", active ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted")}>{children}</button>;
  return <Button type="button" variant="outline" size={large ? "lg" : "default"} aria-pressed={active} onClick={onClick} className={cn("px-1 font-semibold shadow-none", active ? "border-primary bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary" : "text-muted-foreground")}>{children}</Button>;
}

/** A note for the kitchen about one unsent item, typed right under its row. */
function ItemNote({ name, initial, onCancel, onSave }: { name: string; initial: string; onCancel: () => void; onSave: (note: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <form className="mt-2 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); onSave(value.trim()); }}>
      <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }} maxLength={200} placeholder="Note: less spicy, no onion…" aria-label={`Note for ${name}`} className="h-8 min-w-0 flex-1 text-sm" />
      <Button type="submit" size="sm">Save</Button>
    </form>
  );
}

/** One line of the bill amounts: what it is on the left, the figure or its input on the right. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex min-h-8 items-center justify-between gap-3 text-muted-foreground"><span>{label}</span>{children}</div>;
}

/** A small rupee box that saves when you leave it or press Enter. */
function AmountField({ label, initial, disabled, onCommit }: { label: string; initial: string; disabled?: boolean; onCommit: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  const commit = () => { if (Number(value || 0) !== Number(initial || 0)) onCommit(value); };
  return <Input value={value} disabled={disabled} onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} inputMode="decimal" placeholder="0" aria-label={label} className="h-8 w-28 text-right" />;
}

/** Covers the whole bill panel. A discount is a percent of the bill or a fixed amount, never more than the bill. */
function DiscountPanel({ subtotal, current, pending, error, onCancel, onSave }: { subtotal: number; current: number; pending: boolean; error: string; onCancel: () => void; onSave: (amount: string) => void }) {
  const [kind, setKind] = useState<"percent" | "fixed">("fixed");
  const [value, setValue] = useState(current > 0 ? String(current) : "");
  const typed = Number(value || 0);
  const amount = kind === "percent" ? Math.round(subtotal * typed) / 100 : typed;
  const tooMuch = kind === "percent" ? typed > 100 : amount > subtotal;
  return (
    <form className="absolute inset-0 z-10 flex flex-col gap-4 overflow-y-auto bg-background px-4 py-3" onSubmit={(e) => { e.preventDefault(); if (!tooMuch) onSave(amount.toFixed(2)); }}>
      <p className="font-semibold">Discount</p>
      <div className="flex items-start gap-4">
        <fieldset className="space-y-2 text-sm">
          <legend className="sr-only">Discount type</legend>
          {([["percent", "Percentage"], ["fixed", "Fixed"]] as const).map(([k, label]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="discount-kind" checked={kind === k} onChange={() => { setKind(k); setValue(""); }} className="size-4 accent-[var(--primary)]" />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="flex-1 text-xs font-medium text-muted-foreground">
          {kind === "percent" ? "Discount (%)" : "Discount amount (₹)"}
          <Input autoFocus className="mt-1" value={value} onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="0" aria-invalid={tooMuch} />
        </label>
      </div>
      <dl className="space-y-1 rounded-lg border bg-muted/40 p-3 text-sm">
        <div className="flex justify-between text-muted-foreground"><dt>Bill amount</dt><dd className="tabular-nums">{formatINR(subtotal, true)}</dd></div>
        <div className="flex justify-between text-muted-foreground"><dt>Discount</dt><dd className="tabular-nums">− {formatINR(Math.min(amount, subtotal), true)}</dd></div>
        <div className="flex justify-between font-semibold"><dt>After discount</dt><dd className="tabular-nums">{formatINR(Math.max(0, subtotal - amount), true)}</dd></div>
      </dl>
      {tooMuch && <ErrorNote>The discount cannot be more than the bill amount ({formatINR(subtotal, true)}).</ErrorNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button disabled={pending || tooMuch}>{pending && <Loader2 className="animate-spin" />}Save</Button>
      </div>
    </form>
  );
}

/**
 * Quantity box: a whole number or a decimal with up to three places (0.5, 1.25). A sent line saves
 * when you leave the box or press Enter; with `live` every valid keystroke counts at once.
 * Typing empty, zero or over 999 goes back to the quantity it had; the minus button or the red cross removes a line.
 */
function QtyField({ qty, label, disabled, live, onCommit, onRemove }: { qty: number; label: string; disabled?: boolean; live?: boolean; onCommit: (qty: number) => void; /** Minus pressed when one or less is left. */ onRemove: () => void }) {
  const [value, setValue] = useState(String(qty));
  // Follow changes made elsewhere: a tap on the menu tile, or the saved quantity coming back.
  const [seen, setSeen] = useState(qty);
  if (qty !== seen) { setSeen(qty); if (Number(value) !== qty) setValue(String(qty)); }
  const valid = (n: number) => n > 0 && n <= 999;
  const commit = () => {
    const n = round3(Number(value));
    if (!valid(n)) return setValue(String(qty));
    setValue(String(n));
    if (n !== qty) onCommit(n);
  };
  // The buttons move in whole numbers: 1.5 goes to 2.5 or 0.5. Minus at one or less takes the item off.
  const step = (by: number) => { const n = round3(qty + by); if (n <= 0) return onRemove(); if (valid(n)) { setValue(String(n)); onCommit(n); } };
  return (
    <span className="flex w-32 shrink-0 items-center gap-1">
      <Button type="button" variant="outline" size="icon-sm" aria-label="One less" disabled={disabled} onClick={() => step(-1)} className="shrink-0 shadow-none"><Minus /></Button>
    <Input
      value={value}
      disabled={disabled}
      inputMode="decimal"
      aria-label={label}
      className="h-8 min-w-0 flex-1 rounded-md bg-background px-0 text-center text-sm font-semibold tabular-nums"
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        // Digits with at most one dot and three decimals.
        const next = e.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").replace(/(\.\d{3})\d+/, "$1");
        setValue(next);
        const n = Number(next);
        if (live && valid(n) && n !== qty) onCommit(n);
      }}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
    />
      <Button type="button" variant="outline" size="icon-sm" aria-label="One more" disabled={disabled || qty + 1 > 999} onClick={() => step(1)} className="shrink-0 shadow-none"><Plus /></Button>
    </span>
  );
}

/** One tap for the whole bill in a single mode, or type amounts to split it. */
function SettleDialog({
  total,
  pending,
  error,
  onClose,
  onSettle,
}: {
  total: number;
  pending: boolean;
  error: string;
  onClose: () => void;
  onSettle: (pay: Pay) => void;
}) {
  const [pay, setPay] = useState<Pay>({
    cash: "",
    upi: "",
    card: "",
    other: "",
  });
  const paid =
    MODES.reduce((s, [k]) => s + Math.round(Number(pay[k] || 0) * 100), 0) /
    100;
  const left = Math.round((total - paid) * 100) / 100;
  const full = (key: PayMode) =>
    setPay({ cash: "", upi: "", card: "", other: "", [key]: total.toFixed(2) });
  return (
    <Modal title="Settle bill" onClose={onClose}>
      <p className="mb-4 text-center text-3xl font-semibold tabular-nums">
        {money(total)}
      </p>
      <div className="mb-4 grid grid-cols-4 gap-2">
        {MODES.map(([k, label]) => (
          <Button
            key={k}
            type="button"
            variant={
              Number(pay[k]) === total && paid === total ? "default" : "outline"
            }
            onClick={() => full(k)}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {MODES.map(([k, label]) => (
          <label key={k} className="text-xs font-medium">
            {label} (₹)
            <Input
              className="mt-1"
              inputMode="decimal"
              value={pay[k]}
              placeholder="0"
              onChange={(e) =>
                setPay({ ...pay, [k]: e.target.value.replace(/[^0-9.]/g, "") })
              }
            />
          </label>
        ))}
      </div>
      <p
        className={cn(
          "mt-3 text-sm",
          left === 0 ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300",
        )}
      >
        {left === 0
          ? "Payments match the bill."
          : left > 0
            ? `${money(left)} still to collect.`
            : `${money(-left)} more than the bill.`}
      </p>
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      <Button
        size="lg"
        className="mt-4 w-full"
        disabled={pending || left !== 0}
        onClick={() => onSettle(pay)}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Wallet />}Settle{" "}
        {money(total)}
      </Button>
    </Modal>
  );
}

function TextDialog({
  title,
  label,
  placeholder,
  initial = "",
  numeric,
  action,
  destructive,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  title: string;
  label: string;
  placeholder: string;
  initial?: string;
  numeric?: boolean;
  action: string;
  destructive?: boolean;
  pending: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(value);
        }}
      >
        <label className="text-sm font-medium">
          {label}
          <Input
            className="mt-1.5"
            autoFocus
            value={value}
            placeholder={placeholder}
            inputMode={numeric ? "decimal" : undefined}
            onChange={(e) =>
              setValue(
                numeric
                  ? e.target.value.replace(/[^0-9.]/g, "")
                  : e.target.value,
              )
            }
            required={!numeric}
          />
        </label>
        {error && (
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Back
          </Button>
          <Button
            disabled={pending}
            variant={destructive ? "destructive" : "default"}
          >
            {pending && <Loader2 className="animate-spin" />}
            {action}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Only visible on paper (see globals.css): the bill, or one KOT for the kitchen. */
/** KOT heading time: dd/mm/yy and a 24-hour clock, in Indian time. */
const kotStamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

function Receipt({
  order,
  what,
  outletName,
  subOutletName,
}: {
  order: OrderDetail;
  what: "bill" | { kot: number };
  outletName: string;
  subOutletName: string;
}) {
  const kot = what === "bill" ? null : what.kot;
  const lines = order.items.filter(
    (l) => !l.cancelled && (kot === null || l.kotNo === kot),
  );
  const where = order.tableName
    ? `Table ${order.tableName}`
    : typeLabel[order.type];
  const row = { display: "flex", justifyContent: "space-between" } as const;
  if (kot !== null) {
    const dashed = { borderTop: "1px dashed #000", margin: "6px 0 0", paddingTop: 6 } as const;
    const head = { textAlign: "center", fontSize: 14 } as const;
    const totalQty = round3(lines.reduce((s, l) => s + l.qty, 0));
    return (
      <div className="receipt">
        {/* Header lines share one size; only the order type and table are bold. */}
        {/* A later KOT for a table that is already eating: the kitchen adds these to what is out there. */}
        {order.type === "DINE_IN" && kot > 1 && <p style={head}>Running Table</p>}
        <p style={head}>{kotStamp.format(new Date(lines[0]?.createdAt ?? order.createdAt)).replace(",", "")}</p>
        <p style={head}>KOT - {kot}</p>
        <p style={{ ...head, fontWeight: 700 }}>{typeLabel[order.type]}</p>
        {order.type === "DINE_IN" && order.tableName && <p style={{ ...head, fontWeight: 700 }}>Table No: {order.tableName}</p>}
        <p style={dashed}>Created by: {order.createdByName}</p>
        <table style={{ ...dashed, width: "100%", borderBottom: "1px dashed #000", borderCollapse: "separate", borderSpacing: 0, paddingBottom: 6 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", width: "2.2em", fontWeight: 400 }}>No.</th>
              <th style={{ textAlign: "left", fontWeight: 400 }}>Item</th>
              <th style={{ textAlign: "right", fontWeight: 400 }}>Qty.</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id}>
                <td style={{ padding: "1px 0", verticalAlign: "top", fontSize: 14 }}>{i + 1}</td>
                <td style={{ padding: "1px 0", fontWeight: 700, fontSize: 14 }}>{l.name}{l.note && <div style={{ fontWeight: 400, fontSize: 11 }}>[{l.note}]</div>}</td>
                <td style={{ padding: "1px 0", textAlign: "right", verticalAlign: "top", fontSize: 14 }}>{l.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ textAlign: "right", marginTop: 4 }}>{totalQty}</p>
        {order.note && <p style={{ fontSize: 14, marginTop: 6 }}>Order Notes: {order.note}</p>}
      </div>
    );
  }
  return (
    <div className="receipt">
      <p style={{ textAlign: "center", fontWeight: 700, fontSize: 15 }}>
        {kot === null ? outletName : `KOT ${kot}`}
      </p>
      {kot === null && <p style={{ textAlign: "center" }}>{subOutletName}</p>}
      <p style={{ borderTop: "1px dashed #000", marginTop: 6, paddingTop: 6 }}>
        {kot === null ? "Bill" : "Order"} #{order.orderNo} · {where}
      </p>
      <p>
        {formatDateTime(order.billedAt ?? order.createdAt)} ·{" "}
        {order.createdByName}
      </p>
      {order.customerName && (
        <p>
          {order.customerName}
          {order.customerPhone && ` · ${order.customerPhone}`}
        </p>
      )}
      {order.persons && <p>Persons: {order.persons}</p>}
      {order.note && <p style={{ fontWeight: 700 }}>Note: {order.note}</p>}
      <table
        style={{
          width: "100%",
          borderTop: "1px dashed #000",
          borderBottom: "1px dashed #000",
          margin: "6px 0",
          borderCollapse: "collapse",
        }}
      >
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <td style={{ padding: "2px 0" }}>{l.name}</td>
              <td
                style={{
                  textAlign: "right",
                  whiteSpace: "nowrap",
                  padding: "2px 6px",
                }}
              >
                × {l.qty}
              </td>
              {kot === null && (
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {Number(l.amount).toFixed(2)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {kot === null && (
        <>
          <p style={row}>
            <span>Subtotal</span>
            <span>{Number(order.subtotal).toFixed(2)}</span>
          </p>
          {Number(order.discount) > 0 && (
            <p style={row}>
              <span>Discount</span>
              <span>− {Number(order.discount).toFixed(2)}</span>
            </p>
          )}
          {Number(order.packingCharge) > 0 && <p style={row}><span>Packing charge</span><span>{Number(order.packingCharge).toFixed(2)}</span></p>}
          {Number(order.tax) > 0 && <p style={row}><span>Tax</span><span>{Number(order.tax).toFixed(2)}</span></p>}
          {Number(order.roundOff) !== 0 && <p style={row}><span>Round off</span><span>{Number(order.roundOff).toFixed(2)}</span></p>}
          <p style={{ ...row, fontWeight: 700, fontSize: 14 }}>
            <span>Total</span>
            <span>₹ {Number(order.total).toFixed(2)}</span>
          </p>
          {Number(order.tip) > 0 && (
            <>
              <p style={row}><span>Tip</span><span>{Number(order.tip).toFixed(2)}</span></p>
              <p style={{ ...row, fontWeight: 700 }}><span>To pay</span><span>₹ {(Number(order.total) + Number(order.tip)).toFixed(2)}</span></p>
            </>
          )}
          {order.status === "SETTLED" && (
            <p style={row}>
              <span>Paid by</span>
              <span>
                {MODES.filter(([k]) => Number(order[k]) > 0)
                  .map(([, label]) => label)
                  .join(", ")}
              </span>
            </p>
          )}
          <p style={{ textAlign: "center", marginTop: 8 }}>
            Thank you. Visit again.
          </p>
        </>
      )}
    </div>
  );
}
