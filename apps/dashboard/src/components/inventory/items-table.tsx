"use client";

import { Pencil, X } from "lucide-react";
import { Fragment, useState } from "react";

import { Badge } from "@ui/badge";
import { Th } from "@/components/shared/page-parts";
import { IconAction } from "@ui/icon-action";
import { formatINR, formatQty } from "@core/lib/format";
import { cn } from "@ui/utils";

import { SortTh, type ListCtx } from "@/components/shared/list-controls";

import { DeleteItemButton, ItemForm, RowAction, type EditableItem } from "@/components/inventory/forms";
import { RecordLogsButton } from "@/components/shared/record-logs";

export type ItemMasterRow = EditableItem & { category: string; baseUnit: string; active: boolean; qtyOnHand?: string; value?: string };

export function ItemsTable({ products = false, label = "raw materials", outletSlug, rows, list, categories, units, canWrite }: { products?: boolean; label?: string; outletSlug: string; rows: ItemMasterRow[]; list: ListCtx; categories: { id: string; name: string }[]; units: { id: string; symbol: string; name: string }[]; canWrite: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const cols = (products ? 6 : 7) + (canWrite ? 1 : 0);
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="max-lg:[&_td:not([colspan])]:whitespace-nowrap max-lg:[&_th]:whitespace-nowrap w-full min-w-[860px] text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-muted-foreground">
            <SortTh list={list} column="code">Code</SortTh>
            <SortTh list={list} column="name">Name</SortTh>
            {/* Raw materials sort by code or name only; the other headings are plain labels. */}
            {!products && <Th>Category</Th>}
            {products ? <SortTh list={list} column="unit">Base unit</SortTh> : <Th>Base unit</Th>}
            {products ? (
              <>
                <SortTh list={list} column="onHand" className="text-right">Stock</SortTh>
                <SortTh list={list} column="value" className="text-right">Amount</SortTh>
              </>
            ) : (
              <>
                <Th className="text-right">Low stock alert</Th>
                <Th className="text-right">Par level</Th>
              </>
            )}
            {products ? <SortTh list={list} column="status">Status</SortTh> : <Th>Status</Th>}
            {canWrite && <Th className="text-right">Actions</Th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={cols} className="py-10 text-center text-muted-foreground">No {label} match.</td></tr>}
          {rows.map((item) => (
            <Fragment key={item.id}>
              <tr className={cn("border-b", !item.active && "opacity-55", editing === item.id && "border-b-0 bg-muted/40")}>
                <td className="py-3 pr-3 font-mono text-xs font-semibold">{item.code}</td>
                <td className="py-3 pr-3 font-medium">{item.name}</td>
                {!products && <td className="py-3 pr-3 text-muted-foreground">{item.category}</td>}
                <td className="py-3 pr-3"><span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">{item.baseUnit}</span></td>
                {products ? (
                  <>
                    <td className="py-3 pr-3 text-right font-medium tabular-nums">{formatQty(item.qtyOnHand, item.baseUnit)}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{formatINR(item.value, true)}</td>
                  </>
                ) : (
                  <>
                    <td className="py-3 pr-3 text-right tabular-nums text-muted-foreground">{Number(item.lowStockAlert) > 0 ? formatQty(item.lowStockAlert, item.baseUnit) : "Off"}</td>
                    <td className="py-3 pr-3 text-right tabular-nums text-muted-foreground">{item.parLevel ? formatQty(item.parLevel, item.baseUnit) : "—"}</td>
                  </>
                )}
                <td className="py-3 pr-3">{item.active ? <Badge variant="success">Active</Badge> : <Badge variant="outline">Inactive</Badge>}</td>
                {canWrite && (
                  <td className="py-2 text-right">
                    <div className="flex items-start justify-end gap-2">
                      <IconAction label={editing === item.id ? "Close editor" : `Edit ${item.kind === "PRODUCT" ? "product" : "raw material"}`} icon={editing === item.id ? X : Pencil} active={editing === item.id} onClick={() => setEditing(editing === item.id ? null : item.id)} />
                      <RecordLogsButton outletSlug={outletSlug} kind="item" id={item.id} name={`${item.code} · ${item.name}`} />
                      <RowAction kind="item" outletSlug={outletSlug} id={item.id} value={!item.active} label={item.active ? "Deactivate" : "Activate"} icon={item.active ? "deactivate" : "activate"} tone={item.active ? "warning" : "success"} confirm={item.active ? { title: `Deactivate ${item.name}?`, description: "It disappears from purchase, transfer and wastage forms. Its stock and history stay, and you can activate it again.", actionLabel: "Deactivate", destructive: true } : undefined} />
                      <DeleteItemButton outletSlug={outletSlug} itemId={item.id} name={item.name} hasMovements={item.hasMovements} active={item.active} />
                    </div>
                  </td>
                )}
              </tr>
              {editing === item.id && (
                <tr className="border-b bg-muted/40">
                  <td colSpan={cols} className="px-3 pb-5 pt-1">
                    <ItemForm outletSlug={outletSlug} categories={categories} units={units} item={item} onSaved={() => setEditing(null)} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
