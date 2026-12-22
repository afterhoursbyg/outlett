import { FormInput, FormSelect, FormTextarea } from "@ui/form-field";
import { Form } from "@ui/form";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { updateMenuItemAction } from "@/features/menu/api";
import { initialActionState } from "@/shared/api/action-state";
import { Status, labelClass, selectClass } from "@/shared/ui/form-parts";
import { type MenuCategoryRow, type MenuDetails, type MenuItemRow, type MenuVariantOption, type MenuVariant } from "@outlett/types/menu";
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

export function MenuItemEditor({ outletSlug, item, areas, categories, options, onClose }: {
  outletSlug: string; item: MenuItemRow | undefined; areas: MenuArea[]; categories: MenuCategoryRow[]; options: MenuVariantOption[]; onClose: () => void;
}) {
  return createPortal(
    <SidePanel open={!!item} title={item?.name ?? "Edit item"} onClose={onClose} panelClassName="sm:w-[42rem]">
      {item && <Editor key={item.id} {...{ outletSlug, item, areas, categories, options, onClose }} />}
    </SidePanel>, document.body,
  );
}

function Editor({ outletSlug, item, areas, categories, options, onClose }: {
  outletSlug: string; item: MenuItemRow; areas: MenuArea[]; categories: MenuCategoryRow[]; options: MenuVariantOption[]; onClose: () => void;
}) {
  const [section, setSection] = useState<(typeof sections)[number]>("Info");
  const [expectedUpdate] = useState(item.updatedAt ?? "");
  const [details, setDetails] = useState<MenuDetails>(item.details);
  const [price, setPrice] = useState(item.price ?? "");
  const [selection, setSelection] = useState("");
  const [attemptedSave, setAttemptedSave] = useState(false);
  const variants = details.variants ?? [];
  const availableOptions = options.filter((option) => option.active && !variants.some((entry) => entry.catalogId === option.id));
  const attachedVariants = variants.filter((entry) => entry.name);
  const hasAttachedVariants = attachedVariants.length > 0;
  const variantPrices = attachedVariants
    .map((entry) => entry.price.trim())
    .filter((value) => /^\d{1,8}(\.\d{1,2})?$/.test(value))
    .map(Number);
  const displayedPrice = hasAttachedVariants
    ? (variantPrices.length ? String(Math.min(...variantPrices)) : "")
    : price;
  const hasUnselectedVariant = attachedVariants.length !== variants.length;
  const variant = attachedVariants.find((row) => row.id === selection);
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
    <Form onSubmit={(formData) => {
      if (hasUnselectedVariant) {
        setAttemptedSave(true);
        setSection("Variants");
        return;
      }
      onSubmit(formData);
    }} className="flex min-h-full flex-col gap-5">
      <FormInput type="hidden" name="expectedUpdate" value={expectedUpdate} />
      <FormInput type="hidden" name="details" value={JSON.stringify(details)} />
      {hasAttachedVariants && <FormInput type="hidden" name="price" value={price} />}
      <div className="flex gap-2 overflow-x-auto border-b pb-2" aria-label="Item settings">
        {sections.map((name) => (
          <Button key={name} type="button" size="sm" variant={section === name ? "default" : "ghost"} aria-pressed={section === name} onClick={() => setSection(name)}>{name}</Button>
        ))}
      </div>
      <div hidden={section !== "Info"} className={cn("gap-4 sm:grid-cols-2", section === "Info" && "grid")}>
        <label className={labelClass}>Item name<Input className="mt-1" name="name" defaultValue={item.name} aria-required="true" /></label>
        <label className={labelClass}>Category<FormSelect className={cn(selectClass, "mt-1")} name="categoryId" required defaultValue={item.categoryId ?? ""}>
          <option value="" disabled>Choose a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </FormSelect></label>
        <label className={labelClass}>
          Price (₹)
          <Input className="mt-1" name={hasAttachedVariants ? undefined : "price"} inputMode="decimal"
            value={displayedPrice} readOnly={hasAttachedVariants} onChange={(event) => setPrice(event.target.value)} />
        </label>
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
          {attachedVariants.length > 0 && <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 text-sm font-medium">Variation</span>
            <Button type="button" size="sm" variant={!variant ? "secondary" : "outline"} aria-pressed={!variant} onClick={() => setSelection("")}>Base item</Button>
            {attachedVariants.map((entry) => <Button key={entry.id} type="button" size="sm" variant={entry.id === selection ? "secondary" : "outline"} aria-pressed={entry.id === selection} onClick={() => setSelection(entry.id)}>{entry.name || "Unnamed"} {entry.price && formatINR(entry.price, true)}</Button>)}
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
        <section aria-labelledby="item-variants-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="item-variants-heading" className="text-sm font-semibold">Variants</h2>
            <Button type="button" variant="outline" size="sm"
              disabled={availableOptions.length <= variants.length - attachedVariants.length || variants.length >= 30}
              onClick={() => apply({ variants: [...variants, { id: crypto.randomUUID(), name: "", price: "0", active: true, unavailableAreas: [] }] })}>
              <Plus />Add variant
            </Button>
          </div>
          {variants.length === 0 && <p className="text-sm text-muted-foreground">
            {availableOptions.length ? "This item has no variants." : "Create or activate variants in Menu → Variants first."}
          </p>}
          {variants.map((entry, index) => (
            <div key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-3 rounded-xl border bg-card p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_7rem_auto_auto]">
              <label className={cn(labelClass, "col-span-3 min-w-0 sm:col-span-1")}>Variant
                <FormSelect
                  aria-label={`Variant in row ${index + 1}`}
                  aria-invalid={attemptedSave && !entry.name}
                  className={selectClass}
                  value={entry.catalogId ?? (entry.name ? entry.id : "")}
                  onChange={(event) => {
                    const option = availableOptions.find(({ id }) => id === event.target.value);
                    if (!option) return;
                    updateVariant(entry.id, {
                      id: entry.name ? crypto.randomUUID() : entry.id,
                      catalogId: option.id,
                      catalogActive: option.active,
                      name: option.name,
                    });
                  }}
                >
                  {entry.name ? (
                    <option value={entry.catalogId ?? entry.id}>{entry.name}{entry.catalogActive === false ? " (inactive in catalog)" : ""}</option>
                  ) : <option value="" disabled>Select a variant</option>}
                  {availableOptions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                </FormSelect>
              </label>
              <label className={labelClass}>Price (₹)
                <Input className="mt-1.5" inputMode="decimal" maxLength={11} aria-label={`Price for ${entry.name || `variant ${index + 1}`}`}
                  value={entry.price} onChange={(event) => updateVariant(entry.id, { price: event.target.value })} />
              </label>
              <button type="button" role="switch" aria-checked={entry.active} aria-label={`Enable ${entry.name || `variant ${index + 1}`}`}
                className={cn("mb-1.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40", entry.active ? "bg-primary" : "bg-muted-foreground/30")}
                onClick={() => updateVariant(entry.id, { active: !entry.active })}>
                <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", entry.active ? "translate-x-[22px]" : "translate-x-0.5")} />
              </button>
              <Button type="button" size="icon" variant="ghost" className="text-destructive hover:text-destructive"
                aria-label={entry.name ? `Detach ${entry.name}` : `Remove variant row ${index + 1}`}
                onClick={() => apply({ variants: variants.filter((row) => row.id !== entry.id) })}>
                <Trash2 />
              </Button>
            </div>
          ))}
          {attemptedSave && hasUnselectedVariant && <p role="alert" className="text-sm text-destructive">Select a variant in each row or remove the empty row.</p>}
        </section>
      )}
      <div className="sticky bottom-0 mt-auto border-t bg-background pt-3">
        <Status state={state} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save changes</Button></div>
      </div>
    </Form>
  );
}
