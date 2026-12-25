"use client";

import { Plus, Radio, ScrollText, ShoppingBag, ToggleRight, type LucideIcon } from "lucide-react";
import { DiningTableIcon } from "@ui/dining-table-icon";
import Link from "@outlett/api-client/router";

import { ScreenHeader } from "../../shared/ui/screen";
import { useBilling } from "../../shared/outlet-session";

/** The counter's tile menu: one tap to every screen this person may use. */
export function OperationsScreen() {
  const { base, can, canStartOrder, defaultOrderType, dineInEnabled, kotEnabled, liveViewEnabled } = useBilling();
  const tiles: { href: string; label: string; hint: string; icon: LucideIcon; show: boolean }[] = [
    { href: `${base}/order`, label: "New order", hint: "Start an order", icon: Plus, show: !!defaultOrderType },
    { href: base, label: "Table view", hint: "Running and empty tables", icon: DiningTableIcon, show: dineInEnabled },
    { href: `${base}/live`, label: "Live view", hint: kotEnabled ? "Running orders and KOTs" : "Running orders and bills awaiting payment", icon: Radio, show: liveViewEnabled },
    { href: `${base}/order?type=DELIVERY`, label: "Delivery", hint: "Start a delivery order", icon: ShoppingBag, show: canStartOrder("DELIVERY") },
    { href: `${base}/bills`, label: "Orders", hint: "Today's bills and payments", icon: ScrollText, show: can("bill:reports") },
    { href: `${base}/items`, label: "Item on/off", hint: "Switch off what has run out", icon: ToggleRight, show: can("menu:onoff") },
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Operations" />
      <div className="grid flex-1 content-start gap-2 p-3 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        {tiles.filter((t) => t.show).map((t) => (
          <Link key={t.href} href={t.href} className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-primary/5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><t.icon className="size-5" /></span>
            <span className="min-w-0">
              <span className="block font-semibold">{t.label}</span>
              <span className="block text-sm text-muted-foreground">{t.hint}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
