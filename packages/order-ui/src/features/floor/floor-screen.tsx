"use client";

import {
  Bell,
  Bike,
  LockKeyhole,
  LockKeyholeOpen,
  Loader2,
  Clock,
  Eye,
  Printer,
  ReceiptText,
} from "lucide-react";
import { DiningTableIcon } from "@ui/dining-table-icon";
import { PaperBag } from "lucide-react";
import { postOperation } from "@outlett/api-client";
import Link from "@outlett/api-client/router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ErrorNote, Modal, ScreenState } from "../../shared/ui/modal";
import { Tip } from "../../shared/ui/tip";
import { billingKeys } from "../../shared/outlet-api";
import { useBilling } from "../../shared/outlet-session";
import { useFloor } from "./queries";
import { PrintedBillSettlement } from "../orders/printed-bill-settlement";
import { useOrder, useSettle } from "../orders/queries";
import { DineInPanel } from "./dine-in-panel";
import { formatINR } from "@core/lib/format";
import type { FloorTable } from "@outlett/types/billing";
import { Button } from "@ui/button";
import { notify } from "@ui/toast";
import { cn } from "@ui/utils";

const captainGrid = "grid grid-cols-3 gap-2 min-[520px]:grid-cols-4 lg:grid-cols-6";
const areaLabel = (area: string) =>
  area.trim().toLowerCase() === "dining" ? "Dine In" : area;

/** 95 minutes -> "01:35", like a kitchen timer. */
const clock = (m: number) =>
  `${String(Math.floor(Math.max(0, m) / 60)).padStart(2, "0")}:${String(Math.max(0, m) % 60).padStart(2, "0")}`;
const ago = (m: number) =>
  m < 60 ? `${Math.max(0, m)} min` : `${Math.floor(m / 60)} h ${m % 60} min`;

export function FloorScreen() {
  const { base, mode, can, canStartOrder } = useBilling();
  const floor = useFloor();
  const [area, setArea] = useState<string | null>(null);
  const [guestTableId, setGuestTableId] = useState<string | null>(null);
  const [settlementOrderId, setSettlementOrderId] = useState<string | null>(null);
  const captain = mode === "captain";
  const canSettle = !captain && can("bill:settle");
  const canTake = can("order:take");
  const canPickup = canStartOrder("TAKEAWAY");
  const canDelivery = canStartOrder("DELIVERY");

  if (!floor.data)
    return (
      <ScreenState layout="floor" captain={mode === "captain"} canTake={canPickup || canDelivery}
        loading={floor.isPending}
        error={floor.error}
        onRetry={() => floor.refetch()}
      />
    );
  const { tables, others } = floor.data;
  const guestTable = tables.find((table) => table.id === guestTableId);
  const areas = [...new Set(tables.map((t) => t.area))];
  // The counter shows every area on a large screen, where the area tabs are hidden.
  const shown = captain || area === null ? tables : tables.filter((t) => t.area === area);
  const hrefFor = (t: FloorTable) =>
    t.order
      ? `${base}/order/${t.order.id}`
      : `${base}/order?type=DINE_IN&table=${t.id}`;

  return (
    <div className={cn("mx-auto w-full space-y-4 p-3 sm:p-5 sm:pt-3", captain ? "max-w-6xl pb-8" : "max-w-[110rem]")}>
      {canSettle && settlementOrderId && (
        <TableBillSettlement key={settlementOrderId} orderId={settlementOrderId} onClose={() => setSettlementOrderId(null)} />
      )}
      {guestTable && canTake && <DineInPanel key={guestTable.id} table={guestTable} onClose={() => setGuestTableId(null)} />}
      <div className={cn("flex flex-wrap items-center gap-2", captain ? (canPickup || canDelivery) ? "justify-end" : "sr-only" : "border-b border-border/40 pb-3")}>
        {captain ? <h1 className="sr-only">All tables</h1> : <h1 className="mr-auto text-xl font-semibold leading-none">Table view</h1>}
        {canDelivery && (
          <Button asChild variant="outline">
            <Link href={`${base}/order?type=DELIVERY`}>
              <Bike />
              Delivery
            </Link>
          </Button>
        )}
        {canPickup && (
          <Button asChild>
            <Link href={`${base}/order?type=TAKEAWAY`}>
              <PaperBag />
              Pick Up
            </Link>
          </Button>
        )}
      </div>

      {captain ? areas.length > 0 && (
        <nav aria-label="Table areas" className="no-scrollbar sticky top-14 z-20 -mx-3 flex gap-2 overflow-x-auto border-y bg-background px-3 py-2 sm:-mx-5 sm:px-5">
          {areas.map((name, index) => (
            <a key={name} href={`#table-area-${index}`} className="shrink-0 rounded-lg bg-card px-3 py-2 text-sm font-medium text-primary hover:bg-accent">
              {name}
            </a>
          ))}
        </nav>
      ) : <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-2 border-b",
          mode === "pos" && "lg:border-b-0",
        )}
      >
        <div
          className={cn(
            "no-scrollbar -mb-px flex gap-1 overflow-x-auto overflow-y-hidden",
            mode === "pos" && "lg:hidden",
          )}
        >
          {[null, ...areas].map((a) => (
            <button
              key={a ?? "all"}
              type="button"
              onClick={() => setArea(a)}
              aria-current={area === a ? "true" : undefined}
              className={cn(
                "shrink-0 border-b-2 px-3 py-2 text-sm font-semibold transition-colors",
                area === a
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {a === null ? "All areas" : areaLabel(a)}
            </button>
          ))}
        </div>
          <div className="ml-auto flex flex-wrap justify-end gap-x-4 gap-y-1 pb-2 text-sm text-muted-foreground lg:pb-0">
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 rounded-full border border-border bg-card" />
              Blank table
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 rounded-full bg-amber-400" />
              Running table
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 rounded-full bg-emerald-500" />
              Printed table
            </span>
          </div>
      </div>}

      {tables.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card p-8 text-center">
          <DiningTableIcon className="mx-auto size-7 text-muted-foreground/60" />
          <p className="mt-2 font-medium">No tables yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Tables are set up in the dashboard under Menu → Tables.
            {!captain && " Pick Up and delivery work without tables."}
          </p>
        </div>
      )}
      {tables.length > 0 && shown.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No tables{area !== null && ` in ${areaLabel(area)}`}.
        </p>
      )}

      {areas.map((a, index) => {
        const group = shown.filter((table) => table.area === a);
        if (!group.length) return null;
        return (
          <section key={a} id={captain ? `table-area-${index}` : undefined} className={captain ? "scroll-mt-32" : undefined}>
            <h2 className={cn("mb-2 text-sm font-semibold", !captain && "text-muted-foreground")}>
              {captain ? a : areaLabel(a)}
            </h2>
            <div
              className={captain ? captainGrid : "grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12"}
            >
              {group.map((t) => {
                  const order = t.order;
                  const card =
                    mode === "captain" ? (
                      <CaptainCard table={t} />
                    ) : (
                      <PosCard table={t} />
                    );
                  // A free table only opens for people who can take orders.
                  return (
                    <div key={t.id} className="relative">
                      {t.order || canTake ? (
                        <Link
                          href={hrefFor(t)}
                          className="block"
                          aria-label={`Table ${t.name}${t.order ? `, ${t.order.status === "BILLED" ? "bill printed" : "running"}, order ${t.order.orderNo}, ${formatINR(t.order.total)}` : ", empty"}`}
                        >
                          {card}
                        </Link>
                      ) : (
                        card
                      )}
                      {canTake && t.dineIn && (
                        <div className="absolute right-1 top-1 flex gap-1">
                          {t.dineIn.pending && <Button type="button" size="icon" variant="ghost"
                            className="size-7 rounded-md bg-background/90 text-red-600 shadow-sm hover:text-red-700"
                            aria-label={`Review guest request for table ${t.name}`}
                            onClick={() => setGuestTableId(t.id)}>
                            <Bell className="fill-current" />
                          </Button>}
                          <TableOrderingLock table={t} />
                        </div>
                      )}
                      {!captain && order && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex translate-y-1/2 justify-center gap-1.5">
                          {order.status === "BILLED" ? (
                            canSettle && (
                              <Tip label="Settle bill">
                                <button
                                  type="button"
                                  aria-label={`Settle bill for table ${t.name}`}
                                  aria-haspopup="dialog"
                                  className="pointer-events-auto rounded-md border bg-background p-1 text-muted-foreground shadow-sm hover:text-foreground"
                                  onClick={() => setSettlementOrderId(order.id)}
                                >
                                  <ReceiptText className="size-5" />
                                </button>
                              </Tip>
                            )
                          ) : (
                            <>
                              {can("bill:generate") && (
                                <Tip label="Print bill">
                                  <Link
                                    href={`${base}/order/${order.id}?print=bill`}
                                    aria-label={`Print bill for table ${t.name}`}
                                    className="pointer-events-auto rounded-md border bg-background p-1 text-muted-foreground shadow-sm hover:text-foreground"
                                  >
                                    <Printer className="size-5" />
                                  </Link>
                                </Tip>
                              )}
                              <Tip label="View bill amount">
                                <Link
                                  href={`${base}/order/${order.id}?view=bill`}
                                  aria-label={`View order on table ${t.name}`}
                                  className="pointer-events-auto rounded-md border bg-background p-1 text-muted-foreground shadow-sm hover:text-foreground"
                                >
                                  <Eye className="size-5" />
                                </Link>
                              </Tip>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        );
      })}

      {/* Pick up and delivery work like tables: a running order is a card. */}
      {!captain && ([["TAKEAWAY", "Pick Up"], ["DELIVERY", "Delivery"]] as const).map(([type, label]) => {
        const running = others.filter((o) => o.type === type);
        // Nothing running: no section. A new one starts from the Pick Up / Delivery buttons at the top.
        if (running.length === 0) return null;
        return (
          <section key={type}>
            <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{label}</h2>
            <div className={captain ? captainGrid : "grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12"}>
              {running.map((o) => (
                <div key={o.id} className="relative">
                  <Link href={`${base}/order/${o.id}`} className="block" aria-label={`${label} order ${o.orderNo}, ${formatINR(o.total)}`}>
                    {captain
                      ? <CaptainCard table={{ id: o.id, area: label, name: o.customerName || `#${o.orderNo}`, order: o }} />
                      : <PosCard table={{ id: o.id, area: label, name: o.customerName || `#${o.orderNo}`, order: o }} />}
                  </Link>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex translate-y-1/2 justify-center gap-1.5">
                    {can("bill:generate") && (
                      <Tip label="Print bill">
                        <Link href={`${base}/order/${o.id}?print=bill`} aria-label={`Print bill for order ${o.orderNo}`} className="pointer-events-auto rounded-md border bg-background p-1 text-muted-foreground shadow-sm hover:text-foreground"><Printer className="size-5" /></Link>
                      </Tip>
                    )}
                    <Tip label="View bill amount">
                      <Link href={`${base}/order/${o.id}?view=bill`} aria-label={`View order ${o.orderNo}`} className="pointer-events-auto rounded-md border bg-background p-1 text-muted-foreground shadow-sm hover:text-foreground"><Eye className="size-5" /></Link>
                    </Tip>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}

    </div>
  );
}

function TableBillSettlement({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const order = useOrder(orderId);
  const settle = useSettle();
  const bill = order.data;

  if (bill?.status === "BILLED" && !order.error) {
    return (
      <PrintedBillSettlement
        total={Number(bill.total)}
        initialTip={bill.tip}
        pending={settle.isPending}
        error={settle.error?.message ?? ""}
        onClose={onClose}
        onSettle={(pay) => settle.mutate({ orderId, pay }, { onSuccess: onClose })}
      />
    );
  }

  return (
    <Modal title="Settle bill" onClose={() => { if (!settle.isPending) onClose(); }}>
      {order.isPending || settle.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {settle.isPending ? "Settling bill…" : "Loading bill…"}
        </p>
      ) : (
        <ErrorNote>{order.error?.message ?? "This bill is no longer awaiting settlement."}</ErrorNote>
      )}
    </Modal>
  );
}

/** Running = amber, bill printed = green, empty = plain. */
const tone = {
  OPEN: "border-amber-400 bg-amber-100 dark:bg-amber-400/14",
  BILLED: "border-emerald-400 bg-emerald-100 dark:bg-emerald-400/14",
} as const;

/** Tablet card: big table name, a timer tab on top and the amount at the bottom. */
function TableOrderingLock({ table }: { table: FloorTable }) {
  const session = useBilling();
  const client = useQueryClient();
  const unlocked = (table.dineIn?.expiresAt ?? 0) > Date.now();
  const lock = useMutation({
    mutationFn: (enable: boolean) => postOperation<{ ok: true }>("/api/billing/dine-in/unlock", [
      session.outletSlug, table.id, enable, session.mode,
    ]),
    onError: (error) => notify(error.message, "error"),
    onSettled: () => client.invalidateQueries({ queryKey: billingKeys.floor(session) }),
  });

  return (
    <Button type="button" size="icon" variant="ghost" disabled={lock.isPending}
      className="size-7 rounded-md bg-background/90 shadow-sm"
      aria-label={`${unlocked ? "Lock" : "Unlock"} guest ordering for table ${table.name}`}
      onClick={() => lock.mutate(!unlocked)}>
      {lock.isPending ? <Loader2 className="animate-spin" /> : unlocked ? <LockKeyholeOpen /> : <LockKeyhole />}
    </Button>
  );
}

function CaptainCard({ table: t }: { table: FloorTable }) {
  const o = t.order;
  return (
    <div
      className={cn(
        "relative flex aspect-[1/1.04] min-h-24 flex-col items-center justify-center rounded-xl border-2 px-2 pt-6 pb-7 text-center transition-colors",
        o
          ? tone[o.status]
          : "border-transparent bg-card shadow-sm hover:border-primary/40 dark:border-border dark:hover:border-primary/50",
      )}
    >
      {o && (
        <span
          className={cn(
            "absolute top-0 flex items-center gap-1 rounded-b-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums",
            o.status === "OPEN"
              ? "bg-amber-400 text-amber-950"
              : "bg-emerald-400 text-emerald-950",
          )}
        >
          <Clock className="size-3" />
          {clock(o.minutes)}
        </span>
      )}
      <span className="line-clamp-2 max-w-full break-words text-base font-semibold leading-tight sm:text-lg">
        {t.name}
      </span>
      <span
        className={cn(
          "absolute bottom-2 text-sm tabular-nums",
          o ? "font-semibold" : "text-muted-foreground",
        )}
      >
        {o ? <>{o.status === "BILLED" && <span className="sr-only">Bill printed, </span>}{formatINR(o.total)}</> : "Empty"}
      </span>
    </div>
  );
}

/** Counter card: compact, so a whole floor fits on one screen. */
function PosCard({ table: t }: { table: FloorTable }) {
  const o = t.order;
  return (
    <div
      className={cn(
        "flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg border px-1 text-center transition-colors",
        o
          ? tone[o.status]
          : "border-border bg-card hover:border-primary/60",
      )}
    >
      {o && (
        <span className="text-[11px] font-medium tabular-nums">
          {ago(o.minutes)}
        </span>
      )}
      <span className="max-w-full truncate text-sm font-semibold">
        {t.name}
      </span>
      {o && (
        <span className="text-sm font-semibold tabular-nums">
          {formatINR(o.total, true)}
        </span>
      )}
    </div>
  );
}
