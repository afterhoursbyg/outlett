import { FormInput, FormSelect, FormTextarea } from "@ui/form-field";
import { Form } from "@ui/form";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { updateMenuItemAction } from "@/features/menu/api";
import { initialActionState } from "@/shared/api/action-state";
import { Status, labelClass, selectClass } from "@/shared/ui/form-parts";
import { type MenuCategoryRow, type MenuDetails, type MenuItemRow, type MenuVariant } from "@outlett/types/menu";
import { formatINR } from "@core/lib/format";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { SidePanel } from "@ui/side-panel";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

export type MenuArea = { key: string; name: string };
const sections = ["Info", "Areas", "Variants"] as const;

function flip(list: string[] = [], value: string) {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

export function MenuItemEditor({ outletSlug, item, areas, categories, onClose }: {
  outletSlug: string; item: MenuItemRow | undefined; areas: MenuArea[]; categories: MenuCategoryRow[]; onClose: () => void;
}) {
  return createPortal(
    <SidePanel open={!!item} title={item?.name ?? "Edit item"} onClose={onClose} panelClassName="sm:w-[42rem]">
      {item && <Editor key={item.id} {...{ outletSlug, item, areas, categories, onClose }} />}
    </SidePanel>, document.body,
  );
}

function Editor({ outletSlug, item, areas, categories, onClose }: {
  outletSlug: string; item: MenuItemRow; areas: MenuArea[]; categories: MenuCategoryRow[]; onClose: () => void;
}) {
  const [section, setSection] = useState<(typeof sections)[number]>("Info");
  const [details, setDetails] = useState<MenuDetails>(item.details);
  const [price, setPrice] = useState(item.price ?? "");
  const [selection, setSelection] = useState("");
  const variants = details.variants ?? [];
  const variant = variants.find((row) => row.id === selection);
  const { state, pending, onSubmit } = useFormAction(updateMenuItemAction.bind(null, outletSlug, item.id), initialActionState);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state.ok, onClose]);

  function apply(patch: Partial<MenuDetails>) {
    setDetails((old) => ({ ...old, ...patch }));
  }

  function updateVariant(id: string, patch: Partial<MenuVariant>) {
    apply({ variants: variants.map((entry) => entry.id === id ? { ...entry, ...patch } : entry) });
  }

  return (
    <Form onSubmit={onSubmit} className="flex min-h-full flex-col gap-5">
      <FormInput type="hidden" name="details" value={JSON.stringify(details)} />
      <div className="flex gap-2 overflow-x-auto border-b pb-2" aria-label="Item settings">
        {sections.map((name) => (
          <Button key={name} type="button" size="sm" variant={section === name ? "default" : "ghost"} aria-pressed={section === name} onClick={() => setSection(name)}>{name}</Button>
        ))}
      </div>
      <div hidden={section !== "Info"} className={cn("gap-4 sm:grid-cols-2", section === "Info" && "grid")}>
        <label className={labelClass}>Item name<Input className="mt-1" name="name" defaultValue={item.name} aria-required="true" /></label>
        <label className={labelClass}>Category<FormSelect className={cn(selectClass, "mt-1")} name="categoryId" defaultValue={item.categoryId ?? ""}>
          <option value="">Uncategorised</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </FormSelect></label>
        <label className={labelClass}>Price (₹)<Input className="mt-1" name="price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
        <label className={labelClass}>Tax (%)<Input className="mt-1" name="taxPercent" inputMode="decimal" defaultValue={item.taxPercent} /></label>
        <label className={labelClass}>Short code<Input className="mt-1" name="shortCode" maxLength={20} defaultValue={item.shortCode ?? ""} /></label>
        <label className={labelClass}>Guest display name<Input className="mt-1" maxLength={160} value={details.displayName ?? ""} onChange={(event) => apply({ displayName: event.target.value })} /></label>
        <label className={cn(labelClass, "sm:col-span-2")}>Description<FormTextarea className="mt-1 w-full rounded-md border bg-background p-2" maxLength={600} rows={3} value={details.description ?? ""} onChange={(event) => apply({ description: event.target.value })} /></label>
        <fieldset className="sm:col-span-2"><legend className="mb-2 text-sm font-semibold">Spice level</legend><div className="flex flex-wrap items-center gap-2">
          {[1, 2, 3, 4, 5].map((level) => (
            <Button key={level} type="button" size="icon" variant="ghost" aria-label={`${level} out of 5 spicy`} aria-pressed={details.spice === level} onClick={() => apply({ spice: details.spice === level ? 0 : level })}>
              <span aria-hidden="true" className={cn("text-base leading-none", level > (details.spice ?? 0) && "opacity-40 grayscale")}>🌶️</span>
            </Button>
          ))}
        </div></fieldset>
      </div>
      {section === "Areas" && (
        <div className="space-y-3">
          {variants.length > 0 && <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 text-sm font-medium">Variation</span>
            <Button type="button" size="sm" variant={!variant ? "secondary" : "outline"} aria-pressed={!variant} onClick={() => setSelection("")}>Base item</Button>
            {variants.map((entry) => <Button key={entry.id} type="button" size="sm" variant={entry.id === selection ? "secondary" : "outline"} aria-pressed={entry.id === selection} onClick={() => setSelection(entry.id)}>{entry.name || "Unnamed"} {entry.price && formatINR(entry.price, true)}</Button>)}
          </div>}
          <div className="flex justify-between rounded-lg bg-muted p-3 text-sm font-semibold"><span>{variant ? variant.name || "Variant price" : "Base item price"}</span><span>{(variant?.price ?? price) ? formatINR(variant?.price ?? price, true) : "—"}</span></div>
          <div className="divide-y">{areas.map((area) => {
            const on = !(variant ? variant.unavailableAreas : details.unavailableAreas)?.includes(area.key);
            return <div key={area.key} className="flex items-center justify-between gap-2 py-3 text-sm"><span>{area.name}</span>
              <Button type="button" role="switch" aria-checked={on} aria-label={`Available in ${area.name}`} size="sm" variant={on ? "secondary" : "outline"} onClick={() => variant
                ? updateVariant(variant.id, { unavailableAreas: flip(variant.unavailableAreas, area.key) })
                : apply({ unavailableAreas: flip(details.unavailableAreas, area.key) })}>{on ? "On" : "Off"}</Button></div>;
          })}</div>
        </div>
      )}
      {section === "Variants" && (
        <div className="space-y-3">
          <Button type="button" variant="outline" size="sm" disabled={variants.length >= 30} onClick={() => apply({ variants: [...variants, { id: crypto.randomUUID(), name: "", price: "", active: true, unavailableAreas: [] }] })}><Plus />Add variant</Button>
          {variants.length === 0 && <p className="text-sm text-muted-foreground">This item has no variants.</p>}
          {variants.map((entry) => <div key={entry.id} className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
            <label className="min-w-32 flex-1 text-sm">Name<Input className="mt-1" maxLength={80} value={entry.name} onChange={(event) => updateVariant(entry.id, { name: event.target.value })} /></label>
            <label className="w-24 text-sm">Price (₹)<Input className="mt-1" inputMode="decimal" value={entry.price} onChange={(event) => updateVariant(entry.id, { price: event.target.value })} /></label>
            <Button type="button" size="sm" role="switch" aria-label={`Enable ${entry.name || "variant"}`} aria-checked={entry.active} variant={entry.active ? "secondary" : "outline"} onClick={() => updateVariant(entry.id, { active: !entry.active })}>{entry.active ? "On" : "Off"}</Button>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove ${entry.name || "variant"}`} onClick={() => apply({ variants: variants.filter((row) => row.id !== entry.id) })}><Trash2 /></Button>
          </div>)}
        </div>
      )}
      <div className="sticky bottom-0 mt-auto border-t bg-background pt-3">
        <Status state={state} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save changes</Button></div>
      </div>
    </Form>
  );
}
