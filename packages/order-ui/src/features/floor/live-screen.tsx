"use client";

import { Clock, Printer } from "lucide-react";
import Link from "@outlett/api-client/router";
import { useState } from "react";

import { ScreenState } from "../../shared/ui/modal";
import { ScreenHeader, Tabs } from "../../shared/ui/screen";
import { Tip } from "../../shared/ui/tip";
import { useBilling } from "../../shared/outlet-session";
import { useLiveOrders } from "./queries";
import { formatINR } from "@core/lib/format";
import { Badge } from "@ui/badge";
import { cn } from "@ui/utils";

const typeLabel = { DINE_IN: "Dine in", TAKEAWAY: "Pick Up", DELIVERY: "Delivery" } as const;
const FILTERS = [["all", "All"], ["OPEN", "Running"], ["BILLED", "Bill printed"]] as const;

/** Every running order with its KOT lines: what is cooking, and which bills still wait for payment. */
export function LiveScreen() {
  const { base, mode, can, dineInEnabled, kotEnabled } = useBilling();
  const live = useLiveOrders();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>(mode === "captain" ? "BILLED" : "all");
  if (!live.data) return <ScreenState layout="live" loading={live.isPending} error={live.error} onRetry={() => live.refetch()} />;
  const visible = live.data.filter((order) => order.type === "DINE_IN" ? dineInEnabled : mode === "pos");
  const orders = visible.filter((o) => filter === "all" || o.status === filter);
  const waiting = visible.filter((o) => o.status === "BILLED").length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title={mode === "captain" ? "Pending bills" : "Live view"} hint={`${visible.length} running · ${waiting} waiting for payment`} />
      <Tabs value={filter} onChange={setFilter} options={FILTERS} />
      <div className="flex-1 p-3 sm:p-5">
        {orders.length === 0 && <p className="rounded-xl border border-dashed bg-card px-4 py-12 text-center text-sm text-muted-foreground">Nothing here right now.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {orders.map((o) => (
            <article key={o.id} className={cn("flex flex-col rounded-xl border-2 bg-card", o.status === "BILLED" ? "border-emerald-300" : "border-amber-300")}>
              <Link href={`${base}/order/${o.id}`} className={cn("flex items-center gap-2 rounded-t-[10px] px-3 py-2.5", o.status === "BILLED" ? "bg-emerald-50 dark:bg-emerald-400/12" : "bg-amber-50 dark:bg-amber-400/12")}>
                <span className="mr-auto min-w-0">
                  <span className="block truncate font-semibold">{o.tableName ? `Table ${o.tableName}` : typeLabel[o.type]} <span className="font-normal text-muted-foreground">#{o.orderNo}</span></span>
                  <span className="block truncate text-xs text-muted-foreground">{o.takenBy}{o.customerName && ` · ${o.customerName}`}</span>
                </span>
                <span className="flex items-center gap-1 text-xs font-medium tabular-nums"><Clock className="size-3.5" />{o.minutes} min</span>
              </Link>
              <ul className="flex-1 space-y-1 px-3 py-2.5 text-sm">
                {o.lines.map((l, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-7 shrink-0 font-semibold tabular-nums">{l.qty}×</span>
                    <span className="min-w-0 flex-1 truncate">{l.name}</span>
                    {kotEnabled && l.kotNo > 0 && <span className="text-[11px] text-muted-foreground">KOT {l.kotNo}</span>}
                  </li>
                ))}
                {o.lines.length === 0 && <li className="text-muted-foreground">No items.</li>}
              </ul>
              <div className="flex items-center gap-2 border-t px-3 py-2">
                <Badge variant={o.status === "BILLED" ? "success" : "warning"}>{o.status === "BILLED" ? "Bill printed" : "Running"}</Badge>
                <span className="ml-auto font-semibold tabular-nums">{formatINR(o.total, true)}</span>
                {can("bill:generate") && <Tip label="Print bill" side="left"><Link href={`${base}/order/${o.id}?print=bill`} aria-label={`Print bill for order ${o.orderNo}`} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><Printer className="size-4" /></Link></Tip>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
