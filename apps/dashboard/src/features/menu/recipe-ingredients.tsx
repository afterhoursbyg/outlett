import { Check, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { formatINR, formatQty } from "@core/lib/format";
import type { MenuItemRow } from "@outlett/types/menu";
import { Button } from "@ui/button";
import { FormSelect } from "@ui/form-field";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { cn } from "@ui/utils";

import { DataTable, Td, Th } from "@/shared/ui/page-parts";
import { selectClass } from "@/shared/ui/form-parts";
import { saveRecipeAction } from "./api";

type Ingredient = { id: string; code: string; name: string; unit: string; kind: "RAW_MATERIAL" | "PRODUCT" };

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

export function RecipeIngredients({ outletSlug, item, ingredients, canWrite, showCost }: {
  outletSlug: string;
  item: MenuItemRow;
  ingredients: Ingredient[];
  canWrite: boolean;
  showCost: boolean;
}) {
  const [editing, setEditing] = useState(canWrite && item.lines.length === 0);
  if (editing && canWrite) {
    return <RecipeEditor outletSlug={outletSlug} item={item} ingredients={ingredients} onDone={() => setEditing(false)} />;
  }

  return (
    <div className="space-y-4">
      {canWrite && (
        <Button variant={item.lines.length ? "outline" : "default"} size="sm" onClick={() => setEditing(true)}>
          {item.lines.length ? <><Pencil />Edit recipe</> : <><Plus />Add recipe</>}
        </Button>
      )}
      {item.lines.length === 0 ? (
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
    </div>
  );
}
