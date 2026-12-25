"use client";

import { FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { LoadingRows } from "@ui/skeleton";

import { Ban, Bike, Eye, History, LayoutGrid, Loader2, Printer, Search, SquarePen, type LucideIcon } from "lucide-react";
import { DiningTableIcon } from "@ui/dining-table-icon";
import { PaperBag } from "lucide-react";
import Link from "@outlett/api-client/router";
import { useState } from "react";

import { ErrorNote, Modal, ScreenState } from "../../shared/ui/modal";
import { Tip } from "../../shared/ui/tip";
import { useBilling } from "../../shared/outlet-session";
import { useCancelOrder, useOrderLogs } from "../orders/queries";
import { useOrderSearch } from "./queries";
import { formatDateTime, todayIST } from "@core/lib/format";
import { PAGE_SIZES } from "@core/lib/list-params";
import type { OrderLog, OrderRow, OrderType } from "@outlett/types/billing";
import { Button, MenuChevron, menuTriggerClass } from "@ui/button";
import { DataTable, Td, Th } from "@ui/data-table";
import { Input } from "@ui/input";
import { PaginationBar } from "@ui/pagination";
import { SidePanel } from "@ui/side-panel";
import { cn } from "@ui/utils";

const TYPES: readonly (readonly ["all" | OrderType, string, LucideIcon])[] = [
  ["all", "All", LayoutGrid],
  ["DINE_IN", "Dine In", DiningTableIcon],
  ["TAKEAWAY", "Pick Up", PaperBag],
  ["DELIVERY", "Delivery", Bike],
];
const typeLabel = { DINE_IN: "Dine In", TAKEAWAY: "Pick Up", DELIVERY: "Delivery" } as const;

/** Row colour and legend dot for each state of a bill. Orders with no bill printed yet are not listed here. */
const STATUS: Record<OrderRow["status"], { label: string; row: string; dot: string }> = {
  BILLED: { label: "Printed Bill", row: "bg-green-500/25", dot: "bg-green-500" },
  SETTLED: { label: "Paid", row: "bg-orange-300/40", dot: "bg-orange-300" },
  CANCELLED: { label: "Cancelled Bill", row: "bg-red-500/25", dot: "bg-red-500" },
};
const STATUSES = ["BILLED", "SETTLED", "CANCELLED"] as const;

const MODES = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["other", "Other"]] as const;
const SORTS = [["latest", "Latest Date"], ["oldest", "Oldest Date"], ["billHigh", "Bill No. (High to Low)"], ["billLow", "Bill No. (Low to High)"], ["totalHigh", "Total (High to Low)"], ["totalLow", "Total (Low to High)"]] as const;

const EMPTY = { fromDate: "", fromTime: "", toDate: "", toTime: "", billNo: "", table: "", customerName: "", mobile: "", payment: "all", status: "all", totalOp: "eq", total: "" };
type Filters = typeof EMPTY;
const DEFAULT_SIZE = 25;

const amt = (v: string | number) => Number(v).toFixed(2);
const paidBy = (b: OrderRow) => (b.status === "SETTLED" ? MODES.filter(([k]) => Number(b[k]) > 0).map(([, l]) => l).join(", ") || "—" : "—");
const selectClass = "h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

/** A date with an optional time becomes one moment; a missing time means the start (From) or the end (To) of that day. */
const moment = (date: string, time: string, fallback: string) => (date ? `${date}T${time || fallback}` : "");

/** Bills of the last three days (or of a searched period), a page at a time, with the counter's corrections. */
export function BillsScreen() {
  const { base, can, mode, dineInEnabled, pickupEnabled, deliveryEnabled } = useBilling();
  const [type, setType] = useState<"all" | OrderType>("all");
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>("latest");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [searchOpen, setSearchOpen] = useState(false);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [cancelling, setCancelling] = useState<OrderRow | null>(null);
  const [logsFor, setLogsFor] = useState<OrderRow | null>(null);

  const availableTypes = TYPES.filter(([key]) =>
    (key !== "DINE_IN" || dineInEnabled) && (key !== "TAKEAWAY" || pickupEnabled) && (key !== "DELIVERY" || deliveryEnabled),
  );
  const showTypeFilters = mode === "pos" && availableTypes.filter(([key]) => key !== "all").length > 1;
  if (mode === "pos" && type !== "all" && (!showTypeFilters || !availableTypes.some(([key]) => key === type))) {
    setType("all");
    setPage(1);
  }

  const { fromDate, fromTime, toDate, toTime, ...rest } = filters;
  const orders = useOrderSearch({
    ...rest,
    from: moment(fromDate, fromTime, "00:00"),
    to: moment(toDate, toTime, "23:59"),
    type: mode === "captain" ? "DINE_IN" : type === "all" ? "" : type,
    sort: sort === "latest" ? "" : sort,
    page: page === 1 ? "" : String(page),
    size: size === DEFAULT_SIZE ? "" : String(size),
  });
  const data = orders.data;
  const searching = JSON.stringify(filters) !== JSON.stringify(EMPTY);
  const set = (key: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft({ ...draft, [key]: e.target.value });
  /** Any change to what is listed starts again from the first page. */
  const first = <T,>(apply: (v: T) => void) => (v: T) => { apply(v); setPage(1); };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showTypeFilters && (
        <div role="tablist" className="no-scrollbar flex overflow-x-auto overflow-y-hidden border-b px-3 sm:px-5">
          {availableTypes.map(([key, label, Icon]) => (
            <button key={key} type="button" role="tab" aria-selected={type === key} onClick={() => first(setType)(key)} className={cn("flex w-24 shrink-0 flex-col items-center gap-1 border-b-2 py-3 text-sm font-medium transition-colors sm:w-32", type === key ? "border-primary bg-primary/10 text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
              <Icon className="size-6" />
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="min-w-0 flex-1 space-y-2 p-3 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="outline" className={menuTriggerClass} onClick={() => setSearchOpen(!searchOpen)} aria-expanded={searchOpen}>
            <Search />Search<MenuChevron open={searchOpen} />
          </Button>
          <label className="ml-auto flex items-center gap-2 text-sm">
            Sort By
            <FormSelect value={sort} onChange={(e) => first(setSort)(e.target.value as typeof sort)} className={cn(selectClass, "w-auto")}>
              {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </FormSelect>
          </label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {STATUSES.map((s) => <span key={s} className="flex items-center gap-1.5"><span className={cn("size-3.5 rounded-full", STATUS[s].dot)} />{STATUS[s].label}</span>)}
          </div>
        </div>

        {searchOpen && (
          <Form className="rounded-xl border border-l-4 border-l-primary/40 bg-card p-4" onSubmit={() => { first(setFilters)(draft); }}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="From Date" className="sm:col-span-1"><DateTime date={draft.fromDate} time={draft.fromTime} onDate={set("fromDate")} onTime={set("fromTime")} name="From" /></Field>
              <Field label="To Date"><DateTime date={draft.toDate} time={draft.toTime} onDate={set("toDate")} onTime={set("toTime")} name="To" min={draft.fromDate} /></Field>
              <Field label="Bill No."><Input inputMode="numeric" placeholder="Bill No." value={draft.billNo} onChange={(e) => setDraft({ ...draft, billNo: e.target.value.replace(/\D/g, "") })} /></Field>
              <Field label="Table No."><Input placeholder="Table No." value={draft.table} onChange={set("table")} /></Field>
              <Field label="Customer Name"><Input placeholder="Customer Name" value={draft.customerName} onChange={set("customerName")} /></Field>
              <Field label="Mobile"><Input inputMode="tel" placeholder="Mobile" value={draft.mobile} onChange={set("mobile")} /></Field>
              <Field label="Payment Type">
                <FormSelect value={draft.payment} onChange={set("payment")} className={selectClass}>
                  <option value="all">All</option>
                  {MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  <option value="part">Part</option>
                </FormSelect>
              </Field>
              <Field label="Order Status">
                <FormSelect value={draft.status} onChange={set("status")} className={selectClass}>
                  <option value="all">All</option>
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                </FormSelect>
              </Field>
              <Field label="Total" className="lg:col-span-2">
                <div className="flex gap-2">
                  <FormSelect value={draft.totalOp} onChange={set("totalOp")} aria-label="Compare total" className={cn(selectClass, "w-16 shrink-0")}>
                    <option value="eq">=</option>
                    <option value="gt">&gt;</option>
                    <option value="lt">&lt;</option>
                  </FormSelect>
                  <Input inputMode="decimal" placeholder="Total Amount" value={draft.total} onChange={(e) => setDraft({ ...draft, total: e.target.value.replace(/[^0-9.]/g, "") })} />
                </div>
              </Field>
              <div className="flex items-end justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => { setDraft(EMPTY); first(setFilters)(EMPTY); }}>Reset</Button>
                <Button type="submit">{orders.isFetching && <Loader2 className="animate-spin" />}Submit</Button>
              </div>
            </div>
          </Form>
        )}

        {!data ? <ScreenState layout="bills" loading={orders.isPending} error={orders.error} onRetry={() => orders.refetch()} /> : (
          <div className={cn("rounded-xl border bg-card py-5 transition-opacity", orders.isPlaceholderData && "opacity-60")}>
            {orders.error && <div className="mx-3 mb-3 sm:mx-5"><ErrorNote>{orders.error.message}</ErrorNote></div>}
            <DataTable className="mx-0 px-0">
              <thead>
                <tr>
                  <Th className="pl-3">Order No.</Th><Th>Order Type</Th><Th>Customer Phone</Th><Th>Customer Name</Th><Th>Payment Type</Th>
                  <Th className="text-right">Sub Total (₹)</Th><Th className="text-right">Tax (₹)</Th><Th className="text-right">Discount (₹)</Th><Th className="text-right">Grand Total (₹)</Th>
                  <Th>Created</Th><Th><span className="sr-only">Actions</span></Th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((b) => {
                  // A paid bill is corrected by someone who may edit bills; a printed one by whoever may discount or settle it.
                  const canEdit = b.status === "SETTLED" ? can("bill:edit") : b.status === "BILLED" && (can("bill:discount") || can("bill:settle"));
                  return (
                    <tr key={b.id} className={cn("group", STATUS[b.status].row)}>
                      <Td className="pl-3"><Link href={`${base}/order/${b.id}?view=bill`} className="font-semibold text-primary underline underline-offset-2">{b.orderNo}</Link></Td>
                      <Td>
                        {typeLabel[b.type]}{b.tableName && ` (${b.tableName})`}
                      </Td>
                      <Td>{b.customerPhone ?? ""}</Td>
                      <Td>{b.customerName ?? ""}</Td>
                      <Td>{paidBy(b)}</Td>
                      <Td className="text-right tabular-nums">{amt(b.subtotal)}</Td>
                      <Td className="text-right tabular-nums">{amt(b.tax)}</Td>
                      <Td className="text-right tabular-nums">({amt(b.discount)})</Td>
                      <Td className="text-right tabular-nums">
                        {canEdit ? (
                          <Tip label="Edit payment mode and discount">
                            <Link href={`${base}/order/${b.id}?edit=bill`} className="inline-flex items-center gap-1.5 font-semibold text-primary underline underline-offset-2">
                              {amt(b.total)}<SquarePen className="size-3.5" />
                            </Link>
                          </Tip>
                        ) : <span className="font-semibold">{amt(b.total)}</span>}
                      </Td>
                      <Td className="whitespace-nowrap tabular-nums text-muted-foreground">
                        {b.createdAt.replace(/^(\d{4})-(\d{2})-(\d{2})/, "$3-$2-$1")}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <RowLink label="View bill" href={`${base}/order/${b.id}?view=bill`} icon={Eye} />
                          {b.status !== "CANCELLED" && <RowLink label="Print bill" href={`${base}/order/${b.id}?print=bill`} icon={Printer} />}
                          <Tip label="Logs"><Button type="button" variant="outline" size="icon-sm" aria-label={`Logs of bill ${b.orderNo}`} onClick={() => setLogsFor(b)}><History /></Button></Tip>
                          {b.status === "BILLED" && can("bill:cancel") && (
                            <Tip label="Cancel bill"><Button type="button" variant="outline" size="icon-sm" aria-label={`Cancel bill ${b.orderNo}`} onClick={() => setCancelling(b)} className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-300 dark:hover:bg-red-400/15 dark:hover:text-red-200"><Ban /></Button></Tip>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
                {data.rows.length === 0 && <tr><Td colSpan={11} className="py-12 text-center text-muted-foreground">{searching || type !== "all" ? "No bills match." : "No bills printed in the last 3 days."}</Td></tr>}
              </tbody>
            </DataTable>
            <div className="px-3 sm:px-5">
              <PaginationBar
                page={data}
                noun={searching ? "bills" : "bills from the last 3 days"}
                sizeControl={
                  <label className="flex items-center gap-2 text-muted-foreground">
                    Rows
                    <FormSelect value={size} onChange={(e) => first(setSize)(Number(e.target.value))} className="h-8 rounded-md border bg-background px-2 text-sm text-foreground">
                      {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
                    </FormSelect>
                  </label>
                }
                renderPage={(target, props) => <button type="button" onClick={() => setPage(target)} {...props} />}
              />
            </div>
          </div>
        )}
      </div>

      {cancelling && <CancelDialog bill={cancelling} onClose={() => setCancelling(null)} />}
      <SidePanel open={!!logsFor} onClose={() => setLogsFor(null)} title="Change log" subtitle={logsFor ? `Bill ${logsFor.orderNo} · ${typeLabel[logsFor.type]}${logsFor.tableName ? ` (${logsFor.tableName})` : ""}` : undefined}>
        {logsFor && <Logs orderId={logsFor.id} />}
      </SidePanel>
    </div>
  );
}

function RowLink({ label, href, icon: Icon }: { label: string; href: string; icon: LucideIcon }) {
  return <Tip label={label}><Button asChild variant="outline" size="icon-sm"><Link href={href} aria-label={label}><Icon /></Link></Button></Tip>;
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return <div className={cn("text-sm font-medium", className)}>{label}<div className="mt-1.5">{children}</div></div>;
}

/** A date picker with a time beside it. The time only applies once a date is chosen. */
function DateTime({ name, date, time, min, onDate, onTime }: { name: string; date: string; time: string; min?: string; onDate: React.ChangeEventHandler<HTMLInputElement>; onTime: React.ChangeEventHandler<HTMLInputElement> }) {
  return (
    <div className="flex gap-2">
      <Input type="date" aria-label={`${name} date`} value={date} min={min || undefined} max={todayIST()} onChange={onDate} className="min-w-0 flex-1" />
      <Input type="time" aria-label={`${name} time`} value={time} disabled={!date} onChange={onTime} className="w-28 shrink-0" />
    </div>
  );
}

const logDot: Record<OrderLog["tone"], string> = { created: "bg-emerald-500", edited: "bg-amber-500", status: "bg-sky-500", deleted: "bg-red-500" };

/** Who did what to a bill and when, newest first; laid out like the dashboard's change logs. */
function Logs({ orderId }: { orderId: string }) {
  const logs = useOrderLogs(orderId);
  if (logs.error) return <p className="text-sm text-red-600 dark:text-red-300">{logs.error.message}</p>;
  if (!logs.data) return <LoadingRows label="Loading bill history" count={4} leading />;
  return (
    <ol className="space-y-4">
      {logs.data.map((log) => (
        <li key={log.id} className="relative border-l-2 pl-4">
          <span className={cn("absolute -left-[7px] top-1 size-3 rounded-full border-2 border-background", logDot[log.tone])} />
          <p className="text-sm font-semibold">{log.title} by {log.actor}</p>
          <p className="text-xs text-muted-foreground">{formatDateTime(log.at)}</p>
          {log.reason && <p className="mt-1 text-xs text-muted-foreground">Reason: {log.reason}</p>}
          {log.changes.length > 0 && (
            <dl className="mt-2 space-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm">
              {log.changes.map((c, i) => (
                <div key={i} className="grid grid-cols-[8.5rem_1fr] gap-2">
                  <dt className="text-muted-foreground">{c.label}</dt>
                  <dd className="min-w-0 break-words">
                    {c.from !== undefined && c.to !== undefined ? (
                      <><span className="text-muted-foreground line-through decoration-muted-foreground/50">{c.from}</span> <span aria-hidden>→</span><span className="sr-only">changed to</span> <span className="font-medium">{c.to}</span></>
                    ) : <span className="font-medium">{c.to ?? c.from}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ol>
  );
}

function CancelDialog({ bill, onClose }: { bill: OrderRow; onClose: () => void }) {
  const cancel = useCancelOrder();
  const [reason, setReason] = useState("");
  return (
    <Modal title={`Cancel bill ${bill.orderNo}`} onClose={onClose}>
      <Form className="space-y-4" onSubmit={() => { cancel.mutate({ orderId: bill.id, reason }, { onSuccess: onClose }); }}>
        <p className="text-sm text-muted-foreground">{typeLabel[bill.type]}{bill.tableName && ` (${bill.tableName})`} · ₹{amt(bill.total)}. A cancelled bill can&apos;t be brought back.</p>
        <label className="block text-sm font-medium">
          Reason
          <Input className="mt-1.5" autoFocus required minLength={3} maxLength={300} placeholder="Why is this bill cancelled?" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {cancel.error && <ErrorNote>{cancel.error.message}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Keep bill</Button>
          <Button type="submit" variant="destructive" disabled={reason.trim().length < 3 || cancel.isPending}>{cancel.isPending && <Loader2 className="animate-spin" />}Cancel bill</Button>
        </div>
      </Form>
    </Modal>
  );
}
