"use client";

import { Search } from "lucide-react";
import { useState } from "react";

import { ScreenState } from "../../shared/ui/modal";
import { ScreenHeader, Tabs } from "../../shared/ui/screen";
import { useItemAvailability, useSetItemAvailability } from "./queries";
import { formatINR } from "@core/lib/format";
import { Input } from "@ui/input";
import { cn } from "@ui/utils";

const FILTERS = [["all", "All"], ["on", "On"], ["off", "Off"]] as const;

/** Switch an item off when the kitchen runs out: it disappears from every order screen until switched back on. */
export function ItemsScreen() {
  const items = useItemAvailability();
  const set = useSetItemAvailability();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  if (!items.data) return <ScreenState layout="items" loading={items.isPending} error={items.error} onRetry={() => items.refetch()} />;
  const needle = q.trim().toLowerCase();
  const rows = items.data.filter((i) => (filter === "all" || (filter === "on") === i.active) && (!needle || i.name.toLowerCase().includes(needle)));
  const off = items.data.filter((i) => !i.active).length;
  const groups = [...new Set(rows.map((i) => i.category ?? "Other"))];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Item on/off" hint={`${items.data.length} items · ${off} switched off`}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search item" className="w-56 pl-9" />
        </div>
      </ScreenHeader>
      <Tabs value={filter} onChange={setFilter} options={FILTERS} />
      <div className="flex-1 space-y-4 p-3 sm:p-5">
        {rows.length === 0 && <p className="rounded-xl border border-dashed bg-card px-4 py-12 text-center text-sm text-muted-foreground">{items.data.length === 0 ? "This sub-outlet's menu is empty. Add menu items in the dashboard." : "No items match."}</p>}
        {groups.map((g) => (
          <section key={g}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g}</h2>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {rows.filter((i) => (i.category ?? "Other") === g).map((i) => (
                <li key={i.id} className={cn("flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5", !i.active && "bg-muted/50")}>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm font-medium", !i.active && "text-muted-foreground")}>{i.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{i.price == null ? "No price" : formatINR(i.price, true)}</span>
                  </span>
                  <button type="button" role="switch" aria-checked={i.active} aria-label={`${i.name} available`} onClick={() => set.mutate({ id: i.id, active: !i.active })}
                    className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", i.active ? "bg-emerald-500" : "bg-muted-foreground/30")}>
                    <span className={cn("absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform", i.active && "translate-x-5")} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
