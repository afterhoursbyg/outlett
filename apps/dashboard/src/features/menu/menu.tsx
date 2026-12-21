"use client";

import { FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronLeft, ChevronRight, ChevronsUpDown, GripVertical, Loader2, Pencil, Plus, Search, Trash2, UtensilsCrossed, X } from "lucide-react";
import Link from "@outlett/api-client/router";
import { Fragment, useEffect, useOptimistic, useState, useTransition } from "react";

import { initialActionState, type ActionState } from "@/shared/api/action-state";
import { createMenuCategoryAction, createMenuItemAction, deleteMenuCategoryAction, deleteMenuItemAction, renameMenuCategoryAction, reorderMenuAction, saveRecipeAction, toggleMenuItemAction, updateMenuItemAction } from "@/features/menu/api";
import { DeleteButton, FormPanel, Status, labelClass, selectClass } from "@/shared/ui/form-parts";
import { DataTable, Td, Th } from "@/shared/ui/page-parts";
import { RecordLogsButton } from "@/shared/ui/record-logs";
import { MenuItemEditor, type MenuArea } from "./menu-item-editor";
import { DineInQrSettings } from "./dine-in-qr";
import type { TableRow } from "@outlett/types/billing";
import { menuAreaKey } from "@outlett/types/menu";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatDate, formatDateTime, formatINR, formatQty } from "@core/lib/format";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";
import type { MenuCategoryRow, MenuItemRow } from "@outlett/types/menu";

export type Ingredient = { id: string; code: string; name: string; unit: string; kind: "RAW_MATERIAL" | "PRODUCT" };

/* Menu ------------------------------------------------------------------------- */

/** Create a menu item, or edit one when `item` is given. */
export function MenuItemForm({ outletSlug, item, categories, defaultCategoryId, onSaved }: { outletSlug: string; item?: Pick<MenuItemRow, "id" | "name" | "price" | "taxPercent" | "shortCode" | "categoryId">; categories: MenuCategoryRow[]; defaultCategoryId?: string; onSaved?: () => void }) {
  const action = item ? updateMenuItemAction.bind(null, outletSlug, item.id) : createMenuItemAction.bind(null, outletSlug);
  const { state, pending, onSubmit, formKey } = useFormAction(action, initialActionState);
  useEffect(() => {
    if (state.ok && state.at) onSaved?.();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- once per successful save
  return (
    <Form key={item ? item.id : formKey} onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_8rem_8rem_6rem_12rem_auto] lg:items-end">
        <label className={labelClass}>
          Menu item name
          <Input className="mt-1.5" name="name" defaultValue={item?.name} placeholder="Veg steam momos" required autoFocus={!!item} />
        </label>
        <label className={labelClass}>
          Short code
          <Input className="mt-1.5" name="shortCode" defaultValue={item?.shortCode ?? ""} placeholder="vsm" maxLength={20} />
        </label>
        <label className={labelClass}>
          Price (₹)
          <Input className="mt-1.5" name="price" inputMode="decimal" defaultValue={item?.price ?? ""} placeholder="Optional" />
        </label>
        <label className={labelClass}>
          Tax (%)
          <Input className="mt-1.5" name="taxPercent" inputMode="decimal" defaultValue={item && Number(item.taxPercent) > 0 ? String(Number(item.taxPercent)) : ""} placeholder="0" title="Added on top of the price when the item is billed" />
        </label>
        <label className={labelClass}>
          Category
          <FormSelect name="categoryId" className={cn(selectClass, "mt-1.5")} defaultValue={item?.categoryId ?? defaultCategoryId ?? ""}>
            <option value="">Uncategorised</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </FormSelect>
        </label>
        <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : item ? <Check /> : <Plus />}{item ? "Save" : "Add to menu"}</Button>
      </div>
      <Status state={state} />
    </Form>
  );
}

/** On/off switch for whether the item is on the menu. */
function StatusSwitch({ outletSlug, item, canWrite }: { outletSlug: string; item: MenuItemRow; canWrite: boolean }) {
  const [pending, start] = useTransition();
  const on = item.active;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={on ? `Take ${item.name} off the menu` : `Put ${item.name} back on the menu`}
      title={on ? "On menu" : "Off menu"}
      disabled={!canWrite || pending}
      onClick={() => start(async () => { const r = await toggleMenuItemAction(outletSlug, item.id, !on); notify(r.message); })}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60", on ? "bg-primary" : "bg-muted-foreground/30")}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", on ? "translate-x-[22px]" : "translate-x-0.5")} />
      {pending && <Loader2 className="absolute -right-6 size-4 animate-spin text-muted-foreground" />}
    </button>
  );
}

/** "manual" is the drag-and-drop order, which is also the order the billing app shows. */
export type MenuSort = "manual" | "asc" | "desc";

/* Drag and drop order ------------------------------------------------------------ */

type DragApi = {
  /** The row the dragged one is currently over. */
  overId: string | null;
  /** Put on the grip: the only part that starts a drag. */
  handle: (id: string) => { draggable: true; onDragStart: (e: React.DragEvent<HTMLElement>) => void; onDragEnd: () => void };
  /** Put on the row: where a dragged row can be dropped. */
  target: (id: string) => { "data-drag-row": true; onDragOver: (e: React.DragEvent<HTMLElement>) => void; onDrop: (e: React.DragEvent<HTMLElement>) => void };
};

/**
 * Keeps a list in the order people drag it into. The new order shows at once and is saved in
 * the background; if saving fails the list goes back and a message says why.
 */
function useReorder(ids: string[], save: (ids: string[]) => Promise<ActionState>) {
  const [order, setOrder] = useOptimistic(ids);
  const [, start] = useTransition();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  /** `visible` is what is on screen now (one category, one page): rows swap places only among those slots. */
  const bind = (visible: string[]): DragApi => ({
    overId: dragId && overId !== dragId ? overId : null,
    handle: (id) => ({
      draggable: true,
      onDragStart: (e) => {
        setDragId(id);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", id);
        const row = e.currentTarget.closest<HTMLElement>("[data-drag-row]");
        if (row) dragGhost(e, row);
      },
      onDragEnd: () => { setDragId(null); setOverId(null); },
    }),
    target: (id) => ({
      "data-drag-row": true,
      onDragOver: (e) => {
        if (!dragId) return;
        e.preventDefault();
        if (overId !== id) setOverId(id);
      },
      onDrop: (e) => {
        e.preventDefault();
        const from = dragId;
        setDragId(null);
        setOverId(null);
        const to = visible.indexOf(id);
        if (!from || from === id || to < 0 || !visible.includes(from)) return;
        // Dragged down it lands below the row it is dropped on; dragged up, above it.
        const moved = visible.filter((v) => v !== from);
        moved.splice(to, 0, from);
        const slots = new Set(visible);
        let n = 0;
        const next = order.map((x) => (slots.has(x) ? moved[n++] : x));
        start(async () => {
          setOrder(next);
          const result = await save(next);
          if (!result.ok) notify(result.message);
        });
      },
    }),
  });
  return { order, bind };
}

/**
 * What follows the pointer while dragging: a copy of just that row. A table row cannot be used
 * directly (browsers then snapshot far more than the row), so it is copied into a small floating card.
 */
function dragGhost(e: React.DragEvent<HTMLElement>, row: HTMLElement) {
  const rect = row.getBoundingClientRect();
  const ghost = document.createElement("div");
  Object.assign(ghost.style, { position: "fixed", top: "-10000px", left: "0", width: `${rect.width}px`, background: "var(--card, #fff)", border: "1px solid var(--border, #ddd)", borderRadius: "8px", boxShadow: "0 8px 24px rgb(0 0 0 / 0.18)", overflow: "hidden", pointerEvents: "none" });
  const copy = row.cloneNode(true) as HTMLElement;
  if (row instanceof HTMLTableRowElement) {
    // Keep each cell as wide as it is in the real table.
    [...row.cells].forEach((cell, i) => { (copy as HTMLTableRowElement).cells[i].style.width = `${cell.getBoundingClientRect().width}px`; });
    const table = document.createElement("table");
    table.className = row.closest("table")?.className ?? "";
    table.style.width = "100%";
    table.style.minWidth = "0";
    table.createTBody().append(copy);
    ghost.append(table);
  } else {
    ghost.append(copy);
  }
  document.body.append(ghost);
  e.dataTransfer.setDragImage(ghost, e.clientX - rect.left, e.clientY - rect.top);
  // The browser has taken its snapshot by the next tick.
  window.setTimeout(() => ghost.remove(), 0);
}

function Grip({ drag, id, name }: { drag: DragApi; id: string; name: string }) {
  return <span {...drag.handle(id)} role="button" tabIndex={-1} aria-label={`Drag ${name} to move it`} title="Drag to move" className="flex cursor-grab items-center rounded p-1 text-muted-foreground/60 hover:bg-muted hover:text-foreground active:cursor-grabbing"><GripVertical className="size-4" /></span>;
}

function NameTh({ sort, onSort }: { sort: MenuSort; onSort: (s: MenuSort) => void }) {
  const Icon = sort === "manual" ? ChevronsUpDown : sort === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={sort === "manual" ? "none" : sort === "asc" ? "ascending" : "descending"} className={th}>
      <button type="button" title={sort === "manual" ? "Sort A to Z" : sort === "asc" ? "Sort Z to A" : "Back to your own order"} onClick={() => onSort(sort === "manual" ? "asc" : sort === "asc" ? "desc" : "manual")} className={cn("inline-flex items-center gap-1 rounded hover:text-foreground", sort !== "manual" && "text-foreground")}>
        Name
        <Icon className="size-3.5" />
      </button>
    </th>
  );
}
const th = "px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
function ago(iso: string) {
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days === 0) {
    const hours = Math.round((new Date(iso).getTime() - Date.now()) / 3_600_000);
    return hours === 0 ? "just now" : relative.format(hours, "hour");
  }
  return Math.abs(days) < 30 ? relative.format(days, "day") : formatDate(iso);
}

export function MenuTable({ outletSlug, rows, categories, canWrite, showCost, sort, onSort, drag, showCategory, empty, areas }: { outletSlug: string; rows: MenuItemRow[]; categories: MenuCategoryRow[]; canWrite: boolean; showCost: boolean; sort: MenuSort; onSort: (s: MenuSort) => void; /** Null when rows cannot be dragged (no permission, or sorted by name). */ drag: DragApi | null; showCategory: boolean; /** Shown in the body when there are no rows; the header always stays. */ empty: string; areas: MenuArea[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const cols = 7;
  return (
    <>
    <DataTable className="mx-0 min-h-0 flex-1 overflow-auto px-0" tableClassName="min-w-[46rem]">
      <thead className="sticky top-0 z-10 border-b bg-muted/60 backdrop-blur">
        <tr>
          <th scope="col" className="w-8 py-2.5 pl-3"><span className="sr-only">Move</span></th>
          <NameTh sort={sort} onSort={onSort} />
          <th scope="col" className={th}>Short code</th>
          <th scope="col" className={cn(th, "text-right")}>Price</th>
          <th scope="col" className={th}>Status</th>
          <th scope="col" className={th}>Last updated</th>
          <th scope="col" className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.length === 0 && (
          <tr>
            <td colSpan={cols} className="px-3 py-16 text-center text-sm text-muted-foreground">
              <UtensilsCrossed className="mx-auto mb-2 size-6 text-muted-foreground/60" />
              {empty}
            </td>
          </tr>
        )}
        {rows.map((m) => {
          const category = categories.find((c) => c.id === m.categoryId)?.name;
          return (
            <Fragment key={m.id}>
              <tr {...(drag ? drag.target(m.id) : {})} className={cn("group transition-colors hover:bg-muted/40", editing === m.id && "bg-muted/40", drag?.overId === m.id && "bg-primary/10 outline outline-2 -outline-offset-2 outline-primary")}>
                <td className="py-3 pl-3">{drag ? <Grip drag={drag} id={m.id} name={m.name} /> : <span title={canWrite ? "Switch back to your own order (click Name) to drag" : undefined} className="flex p-1 text-muted-foreground/25"><GripVertical className="size-4" /></span>}</td>
                <td className="px-3 py-3">
                  <p className={cn("font-medium", !m.active && "text-muted-foreground")}>{m.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {showCategory && <>{category ?? "Uncategorised"} · </>}
                    <Link href={`/outlet/${outletSlug}/inventory/recipes#${m.id}`} className="text-primary hover:underline">
                      {m.lines.length ? `${m.lines.length} ingredient${m.lines.length === 1 ? "" : "s"}` : "Add recipe"}
                    </Link>
                    {showCost && m.recipeCost && <> · cost {formatINR(m.recipeCost, true)}</>}
                  </p>
                </td>
                <td className="px-3 py-3 font-mono text-xs italic text-muted-foreground">{m.shortCode || "—"}</td>
                <td className="px-3 py-3 text-right font-medium tabular-nums">{m.price ? formatINR(m.price, true) : <span className="font-normal text-muted-foreground">—</span>}</td>
                <td className="px-3 py-3"><StatusSwitch outletSlug={outletSlug} item={m} canWrite={canWrite} /></td>
                <td className="px-3 py-3 text-muted-foreground" title={formatDateTime(m.updatedAt ?? m.createdAt)}>{ago(m.updatedAt ?? m.createdAt)}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    {canWrite && <IconAction label="Edit menu item" icon={Pencil} onClick={() => setEditing(m.id)} />}
                    <RecordLogsButton outletSlug={outletSlug} kind="menu_item" id={m.id} name={m.name} />
                    {canWrite && <DeleteButton label="Delete menu item" action={() => deleteMenuItemAction(outletSlug, m.id)} confirmTitle={`Delete "${m.name}"?`} confirmText="The menu item and its recipe are removed. Stock is not affected. This cannot be undone." />}
                  </div>
                </td>
              </tr>
            </Fragment>
          );
        })}
      </tbody>
    </DataTable>
    <MenuItemEditor outletSlug={outletSlug} item={rows.find((row) => row.id === editing)} areas={areas} categories={categories} onClose={() => setEditing(null)} />
    </>
  );
}

/* Recipes ---------------------------------------------------------------------- */

type DraftLine = { key: number; itemId: string; qty: string };

function RecipeEditor({ outletSlug, item, ingredients, onDone }: { outletSlug: string; item: MenuItemRow; ingredients: Ingredient[]; onDone: () => void }) {
  const [lines, setLines] = useState<DraftLine[]>(() => (item.lines.length ? item.lines.map((l, i) => ({ key: i, itemId: l.itemId, qty: l.qty })) : [{ key: 0, itemId: "", qty: "" }]));
  const [nextKey, setNextKey] = useState(lines.length);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  // Ingredients that were deactivated after the recipe was saved still show, so the recipe can be fixed.
  const options = (current: string) => {
    const list = [...ingredients];
    const old = item.lines.find((l) => l.itemId === current);
    if (current && !byId.has(current) && old) list.push({ id: old.itemId, code: old.code, name: `${old.name} (inactive)`, unit: old.unit, kind: old.kind });
    return list;
  };
  const update = (key: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function save() {
    const filled = lines.filter((l) => l.itemId || l.qty.trim());
    if (filled.some((l) => !l.itemId)) return setError("Choose an ingredient on every row, or remove the empty row.");
    if (filled.some((l) => !(Number(l.qty) > 0))) return setError("Enter a quantity greater than zero on every row.");
    if (new Set(filled.map((l) => l.itemId)).size !== filled.length) return setError("Each ingredient can appear only once.");
    setError("");
    start(async () => {
      const r = await saveRecipeAction(outletSlug, item.id, filled.map((l) => ({ itemId: l.itemId, qty: l.qty.trim() })));
      if (!r.ok) return setError(r.message);
      notify(r.message);
      onDone();
    });
  }

  const products = ingredients.some((i) => i.kind === "PRODUCT");
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Quantities are for one portion, in each ingredient&apos;s base unit.</p>
      <div className="space-y-2">
        {lines.map((l) => {
          const ing = byId.get(l.itemId) ?? item.lines.find((x) => x.itemId === l.itemId);
          return (
            <div key={l.key} className="flex flex-wrap items-center gap-2">
              <FormSelect aria-label="Ingredient" value={l.itemId} onChange={(e) => update(l.key, { itemId: e.target.value })} className={cn(selectClass, "mt-0 min-w-56 flex-1")}>
                <option value="">Choose ingredient…</option>
                {products ? (
                  <>
                    <optgroup label="Raw materials">{options(l.itemId).filter((i) => i.kind === "RAW_MATERIAL").map((i) => <option key={i.id} value={i.id}>{i.name} · {i.code}</option>)}</optgroup>
                    <optgroup label="Products">{options(l.itemId).filter((i) => i.kind === "PRODUCT").map((i) => <option key={i.id} value={i.id}>{i.name} · {i.code}</option>)}</optgroup>
                  </>
                ) : options(l.itemId).map((i) => <option key={i.id} value={i.id}>{i.name} · {i.code}</option>)}
              </FormSelect>
              <div className="flex items-center gap-1.5">
                <Input aria-label="Quantity" inputMode="decimal" value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} placeholder="Qty" className="w-28 text-right" />
                <span className="w-10 font-mono text-xs text-muted-foreground">{ing?.unit ?? ""}</span>
              </div>
              <IconAction label="Remove ingredient" icon={Trash2} tone="danger" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => { setLines((ls) => [...ls, { key: nextKey, itemId: "", qty: "" }]); setNextKey((k) => k + 1); }}><Plus />Add ingredient</Button>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onDone} disabled={pending}>Cancel</Button>
          <Button type="button" size="sm" onClick={save} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Check />}Save recipe</Button>
        </div>
      </div>
      {error && <p role="status" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

function RecipeCard({ outletSlug, item, ingredients, canWrite, showCost }: { outletSlug: string; item: MenuItemRow; ingredients: Ingredient[]; canWrite: boolean; showCost: boolean }) {
  const [editing, setEditing] = useState(false);
  return (
    <Card id={item.id} className={cn("scroll-mt-24", !item.active && "opacity-70")}>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {item.name}
            {!item.active && <Badge variant="secondary">Off menu</Badge>}
          </CardTitle>
          <CardDescription className="mt-1">
            {item.price ? `Sells at ${formatINR(item.price, true)}` : "No price set"}
            {showCost && item.recipeCost && <> · ingredient cost {formatINR(item.recipeCost, true)}{item.price && Number(item.price) > 0 && <> ({Math.round((Number(item.recipeCost) / Number(item.price)) * 100)}% of price)</>}</>}
          </CardDescription>
        </div>
        <RecordLogsButton outletSlug={outletSlug} kind="menu_item" id={item.id} name={item.name} />
        {canWrite && !editing && (
          <Button variant={item.lines.length ? "outline" : "default"} size="sm" onClick={() => setEditing(true)}>
            {item.lines.length ? <><Pencil />Edit recipe</> : <><Plus />Add recipe</>}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <RecipeEditor outletSlug={outletSlug} item={item} ingredients={ingredients} onDone={() => setEditing(false)} />
        ) : item.lines.length === 0 ? (
          <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">No recipe yet.</p>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Ingredient</Th>
                <Th className="text-right">Qty per portion</Th>
                {showCost && <Th className="text-right">Cost</Th>}
              </tr>
            </thead>
            <tbody>
              {item.lines.map((l) => (
                <tr key={l.itemId} className="group">
                  <Td className="font-mono text-xs font-semibold">{l.code}</Td>
                  <Td className="font-medium">{l.name}</Td>
                  <Td className="text-right tabular-nums">{formatQty(l.qty, l.unit)}</Td>
                  {showCost && <Td className="text-right tabular-nums">{l.cost ? formatINR(l.cost, true) : <span className="text-muted-foreground">—</span>}</Td>}
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </CardContent>
    </Card>
  );
}

/** One card per menu item, each with its recipe table and an editor. */
export function RecipeBoard({ outletSlug, rows, ingredients, canWrite, showCost }: { outletSlug: string; rows: MenuItemRow[]; ingredients: Ingredient[]; canWrite: boolean; showCost: boolean }) {
  const [filter, setFilter] = useState<"all" | "missing">("all");
  const missing = rows.filter((r) => r.lines.length === 0).length;
  const shown = filter === "missing" ? rows.filter((r) => r.lines.length === 0) : rows;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <BookOpen className="size-4 text-muted-foreground" />
        <span className="text-muted-foreground">{rows.length - missing} of {rows.length} menu items have a recipe.</span>
        {missing > 0 && (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setFilter(filter === "all" ? "missing" : "all")}>
            {filter === "all" ? `Show only the ${missing} without a recipe` : "Show all menu items"}
          </Button>
        )}
      </div>
      {shown.map((m) => <RecipeCard key={m.id} outletSlug={outletSlug} item={m} ingredients={ingredients} canWrite={canWrite} showCost={showCost} />)}
    </div>
  );
}

/* Items with a categories panel on the left ------------------------------------ */

const ALL = "all";
const NONE = "none";
type StatusFilter = "all" | "on" | "off";
type RecipeFilter = "all" | "with" | "without";
const toolbarSelect = cn(selectClass, "h-9 w-auto pr-8 text-sm");

/**
 * Petpooja-style menu screen: edge to edge under the app header, a categories rail on the left
 * and the items on the right with a title bar, a search/filter bar, the table and a pager.
 */
export function MenuItemsView({ outletSlug, subOutletId, subOutletName, rows, categories, canWrite, showCost, tables, qrEnabled, canManageQr }: { outletSlug: string; subOutletId: string; subOutletName: string; rows: MenuItemRow[]; categories: MenuCategoryRow[]; canWrite: boolean; showCost: boolean; tables: TableRow[]; qrEnabled: boolean; canManageQr: boolean }) {
  const areas = [
    ...new Map(tables.filter((table) => table.active).map(({ area }) => [menuAreaKey(area), { key: menuAreaKey(area), name: area.toLowerCase() === "dining" ? "Dine In" : area }])).values(),
    { key: "takeaway", name: "Pick Up" }, { key: "delivery", name: "Delivery" },
  ];
  const [selected, setSelected] = useState(ALL);
  const [catQ, setCatQ] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [recipe, setRecipe] = useState<RecipeFilter>("all");
  const [sort, setSort] = useState<MenuSort>("manual");
  const [perPage, setPerPage] = useState(25);
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);

  // Items keep the order people drag them into; the billing app shows the same order. Categories are ordered on the Categories page.
  const itemOrder = useReorder(rows.map((r) => r.id), (ids) => reorderMenuAction(outletSlug, "items", ids));
  const ordered = itemOrder.order.map((id) => rows.find((r) => r.id === id)).filter((r) => r !== undefined);

  const uncategorised = rows.filter((r) => !r.categoryId).length;
  // "All items" on top, then the categories; items without a category get their own entry at the bottom.
  const entries = [
    { id: ALL, name: "All items", count: rows.length },
    ...categories,
    ...(uncategorised && categories.length ? [{ id: NONE, name: "Uncategorised", count: uncategorised }] : []),
  ];
  const current = entries.find((e) => e.id === selected) ?? entries[0];
  const shownEntries = entries.filter((e) => e.id === ALL || e.name.toLowerCase().includes(catQ.trim().toLowerCase()));

  const needle = q.trim().toLowerCase();
  const matching = ordered
    .filter((r) => current.id === ALL || (current.id === NONE ? !r.categoryId : r.categoryId === current.id))
    .filter((r) => !needle || r.name.toLowerCase().includes(needle) || !!r.shortCode?.toLowerCase().includes(needle))
    .filter((r) => status === "all" || (status === "on" ? r.active : !r.active))
    .filter((r) => recipe === "all" || (recipe === "with" ? r.lines.length > 0 : r.lines.length === 0));
  const filtered = sort === "manual" ? matching : [...matching].sort((a, b) => a.name.localeCompare(b.name) * (sort === "asc" ? 1 : -1));
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const pageNo = Math.min(page, pages - 1);
  const visibleRows = filtered.slice(pageNo * perPage, pageNo * perPage + perPage);
  const itemDrag = canWrite && sort === "manual" ? itemOrder.bind(visibleRows.map((r) => r.id)) : null;
  const filtersOn = !!needle || status !== "all" || recipe !== "all";
  // Any filter change goes back to the first page.
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0); };

  return (
    <div className="-m-4 flex flex-col bg-card sm:-m-6 lg:-m-8 lg:h-[calc(100dvh-4rem)] lg:flex-row">
      {/* Categories rail */}
      <aside className="flex shrink-0 flex-col border-b bg-muted/30 lg:w-72 lg:border-b-0 lg:border-r">
        <div className="shrink-0 space-y-3 border-b px-4 py-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Categories</h2>
            <Link href={`/outlet/${outletSlug}/menu/categories`} className="text-xs font-medium text-primary hover:underline">Manage</Link>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={catQ} onChange={(e) => setCatQ(e.target.value)} placeholder="Search categories" className="h-9 bg-background pl-9" />
          </div>
        </div>
        <nav className="max-h-64 space-y-1 overflow-y-auto p-3 lg:max-h-none lg:flex-1">
          {shownEntries.map((e) => {
            const on = current.id === e.id;
            return (
              <button key={e.id} type="button" onClick={() => { setSelected(e.id); setPage(0); }} aria-current={on ? "true" : undefined}
                className={cn("flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-sm transition-colors", on ? "bg-primary/10 font-semibold text-primary ring-1 ring-primary/40" : "font-medium text-foreground hover:bg-muted")}>
                <span className="truncate">{e.name}</span>
                <span className={cn("ml-2 min-w-7 rounded-full px-2 py-0.5 text-center text-xs tabular-nums", on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{e.count}</span>
              </button>
            );
          })}
          {shownEntries.length === 1 && catQ && <p className="px-3 py-2 text-xs text-muted-foreground">No category matches.</p>}
        </nav>
      </aside>

      {/* Items */}
      <section className="flex min-h-[32rem] min-w-0 flex-1 flex-col">
        {/* Title bar */}
        <div className="flex min-h-16 shrink-0 flex-wrap items-center gap-2 border-b px-5 py-2">
          <h1 className="mr-auto text-lg font-semibold">Menu items</h1>
          <RecordLogsButton outletSlug={outletSlug} kind="menu_settings" id={subOutletId} name={subOutletName} />
          {canManageQr && <DineInQrSettings outletSlug={outletSlug} tables={tables.filter((table) => table.active)} enabled={qrEnabled} />}
          <Button asChild variant="outline" size="sm"><Link href={`/outlet/${outletSlug}/inventory/recipes`}><BookOpen />Item recipes</Link></Button>
          {canWrite && <Button size="sm" onClick={() => setAdding((v) => !v)}>{adding ? <X /> : <Plus />}{adding ? "Close" : "Add item"}</Button>}
        </div>

        {canWrite && adding && (
          <div className="shrink-0 border-b bg-muted/30 px-5 py-4">
            <p className="mb-3 text-sm font-medium">New menu item</p>
            <MenuItemForm outletSlug={outletSlug} categories={categories} defaultCategoryId={categories.some((c) => c.id === current.id) ? current.id : undefined} />
          </div>
        )}

        {/* Search and filters */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Search name or short code" className="h-9 w-64 pl-9" />
          </div>
          <FormSelect aria-label="Status" value={status} onChange={(e) => reset(setStatus)(e.target.value as StatusFilter)} className={toolbarSelect}>
            <option value="all">All statuses</option>
            <option value="on">On menu</option>
            <option value="off">Off menu</option>
          </FormSelect>
          <FormSelect aria-label="Recipe" value={recipe} onChange={(e) => reset(setRecipe)(e.target.value as RecipeFilter)} className={toolbarSelect}>
            <option value="all">Any recipe</option>
            <option value="with">With recipe</option>
            <option value="without">Without recipe</option>
          </FormSelect>
          {filtersOn && <Button variant="ghost" size="sm" onClick={() => { setQ(""); setStatus("all"); setRecipe("all"); setPage(0); }}><X />Clear</Button>}
        </div>

        {/* Table */}
        <MenuTable areas={areas} outletSlug={outletSlug} rows={visibleRows} categories={categories} canWrite={canWrite} showCost={showCost} sort={sort} onSort={(v) => { setSort(v); setPage(0); }} drag={itemDrag} showCategory={current.id === ALL}
            empty={rows.length === 0 ? (canWrite ? "No menu items yet. Use Add item to create the first one." : "No menu items yet.") : current.id !== ALL && current.count === 0 ? `No menu items in ${current.name} yet.` : "No menu items match these filters."} />

        {/* Pager */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t px-5 py-3 text-sm text-muted-foreground">
          <span className="tabular-nums">{filtered.length ? `${pageNo * perPage + 1}–${pageNo * perPage + visibleRows.length}` : 0} of {filtered.length}</span>
          <div className="ml-auto flex items-center gap-2">
            <label className="flex items-center gap-2">
              Rows
              <FormSelect value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(0); }} className={toolbarSelect}>
                {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </FormSelect>
            </label>
            <IconAction label="Previous page" icon={ChevronLeft} onClick={() => setPage(Math.max(0, pageNo - 1))} disabled={pageNo === 0} />
            <span className="tabular-nums">{pageNo + 1} / {pages}</span>
            <IconAction label="Next page" icon={ChevronRight} onClick={() => setPage(Math.min(pages - 1, pageNo + 1))} disabled={pageNo >= pages - 1} />
          </div>
        </div>
      </section>
    </div>
  );
}

/* Categories management -------------------------------------------------------- */

function CategoryForm({ outletSlug, category, onSaved }: { outletSlug: string; category?: MenuCategoryRow; onSaved?: () => void }) {
  const action = category ? renameMenuCategoryAction.bind(null, outletSlug, category.id) : createMenuCategoryAction.bind(null, outletSlug);
  const { state, pending, onSubmit, formKey } = useFormAction(action, initialActionState);
  useEffect(() => {
    if (state.ok && state.at) onSaved?.();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- once per successful save
  return (
    <Form key={category ? category.id : formKey} onSubmit={onSubmit} className="space-y-2">
      <div className="flex items-end gap-3">
        <label className={cn(labelClass, "flex-1")}>
          Category name
          <Input className="mt-1.5" name="name" defaultValue={category?.name} placeholder="Momos" required />
        </label>
        <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : category ? <Check /> : <Plus />}{category ? "Save" : "Add category"}</Button>
      </div>
      <Status state={state} />
    </Form>
  );
}

export function MenuCategoriesView({ outletSlug, subOutletId, subOutletName, categories, canWrite }: { outletSlug: string; subOutletId: string; subOutletName: string; categories: MenuCategoryRow[]; canWrite: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const reorder = useReorder(categories.map((c) => c.id), (ids) => reorderMenuAction(outletSlug, "categories", ids));
  const ordered = reorder.order.map((id) => categories.find((c) => c.id === id)).filter((c) => c !== undefined);
  const drag = canWrite ? reorder.bind(ordered.map((c) => c.id)) : null;
  return (
    <div className="space-y-4">
      <RecordLogsButton outletSlug={outletSlug} kind="menu_settings" id={subOutletId} name={subOutletName} />
      {canWrite && <FormPanel title="New category" description="Group menu items, e.g. Momos or Rolls." buttonLabel="New category"><CategoryForm outletSlug={outletSlug} /></FormPanel>}
      <Card>
        <CardContent className="p-5">
          {categories.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No categories yet.</p> : (
            <DataTable>
              <thead><tr>{drag && <Th className="w-8"><span className="sr-only">Move</span></Th>}<Th>Category</Th><Th className="text-right">Menu items</Th>{canWrite && <Th className="text-right">Actions</Th>}</tr></thead>
              <tbody>
                {ordered.map((c) => (
                  <Fragment key={c.id}>
                    <tr {...(drag ? drag.target(c.id) : {})} className={cn(drag?.overId === c.id && "bg-primary/10 outline outline-2 -outline-offset-2 outline-primary")}>
                      {drag && <Td><Grip drag={drag} id={c.id} name={c.name} /></Td>}
                      <Td className="font-medium">{c.name}</Td>
                      <Td className="text-right tabular-nums">{c.count}</Td>
                      {canWrite && (
                        <Td className="text-right">
                          <div className="flex justify-end gap-2">
                            <IconAction label={editing === c.id ? "Cancel" : "Rename category"} icon={editing === c.id ? X : Pencil} onClick={() => setEditing(editing === c.id ? null : c.id)} />
                            <RecordLogsButton outletSlug={outletSlug} kind="menu_category" id={c.id} name={c.name} />
                            <DeleteButton label="Delete category" action={() => deleteMenuCategoryAction(outletSlug, c.id)} confirmTitle={`Delete "${c.name}"?`} confirmText="Its menu items stay on the menu and become uncategorised." />
                          </div>
                        </Td>
                      )}
                    </tr>
                    {editing === c.id && <tr className="bg-muted/40"><Td colSpan={4}><CategoryForm outletSlug={outletSlug} category={c} onSaved={() => setEditing(null)} /></Td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </DataTable>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
