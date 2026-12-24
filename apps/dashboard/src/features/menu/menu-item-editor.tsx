import { FormInput, FormSelect, FormTextarea } from "@ui/form-field";
import { Form } from "@ui/form";
import { ArrowLeft, ArrowRight, ListPlus, Loader2, Plus, Trash2, UtensilsCrossed, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createMenuItemAction, updateMenuItemAction } from "@/features/menu/api";
import { initialActionState } from "@/shared/api/action-state";
import { Status, labelClass, selectClass } from "@/shared/ui/form-parts";
import { type MenuCategoryRow, type MenuDetails, type MenuItemRow, type MenuTax, type MenuVariantOption, type MenuVariant } from "@outlett/types/menu";
import { formatINR } from "@core/lib/format";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { SearchDropdown } from "@ui/search-dropdown";
import { SidePanel } from "@ui/side-panel";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

export type MenuArea = { key: string; name: string };
const sections = ["Info", "Areas", "Variants"] as const;

function flip(list: string[] = [], value: string) {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

type ItemFormProps = {
  outletSlug: string; areas: MenuArea[]; categories: MenuCategoryRow[]; options: MenuVariantOption[]; taxes: MenuTax[];
  onClose: () => void;
};

export function MenuCreationChooser({ onChoose, onClose }: {
  onChoose: (mode: "single" | "multiple") => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return <dialog ref={dialog} aria-labelledby="menu-add-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-foreground/40 sm:p-7">
    <div className="mb-5 flex items-center justify-between gap-3">
      <h2 id="menu-add-title" className="text-lg font-semibold">Add menu items</h2>
      <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={onClose}><X /></Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {([
        { mode: "single", icon: UtensilsCrossed, label: "Single item", description: "Create one dish or product with pricing and variants." },
        { mode: "multiple", icon: ListPlus, label: "Several items", description: "Save each item and open a fresh form for the next one." },
      ] as const).map(({ mode, icon: Icon, label, description }) => (
        <button key={mode} type="button" onClick={() => onChoose(mode)}
          className="group rounded-xl border bg-background p-4 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="mb-3 flex items-center justify-between"><Icon className="size-5 text-primary" /><ArrowRight className="size-4 text-muted-foreground group-hover:text-primary" /></span>
          <span className="block font-semibold">{label}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
        </button>
      ))}
    </div>
  </dialog>;
}

export function NewMenuItemEditor({ onClose, ...props }: ItemFormProps & {
  defaultCategoryId?: string; multiple: boolean; onSaved: () => void;
}) {
  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
      <h1 className="text-xl font-semibold">Add menu item</h1>
      <Button type="button" variant="outline" onClick={onClose}><ArrowLeft />Back to menu</Button>
    </header>
    <Editor {...props} onClose={onClose} />
  </div>;
}

export function MenuItemEditor({ outletSlug, item, areas, categories, options, taxes, onClose }: {
  outletSlug: string; item: MenuItemRow | undefined; areas: MenuArea[]; categories: MenuCategoryRow[]; options: MenuVariantOption[]; taxes: MenuTax[]; onClose: () => void;
}) {
  return createPortal(
    <SidePanel open={!!item} title={item?.name ?? "Edit item"} onClose={onClose} panelClassName="sm:w-[42rem]">
      {item && <Editor key={item.id} {...{ outletSlug, item, areas, categories, options, taxes, onClose }} />}
    </SidePanel>, document.body,
  );
}

function Editor({ outletSlug, item, areas, categories, options, taxes, onClose, onSaved = onClose, defaultCategoryId, multiple }: ItemFormProps & {
  item?: MenuItemRow; defaultCategoryId?: string; multiple?: boolean; onSaved?: () => void;
}) {
  const creating = !item;
  const [section, setSection] = useState<(typeof sections)[number]>("Info");
  const [expectedUpdate] = useState(item?.updatedAt ?? "");
  const [details, setDetails] = useState<MenuDetails>(item?.details ?? {});
  const assignedTaxes = item?.taxIds ?? (item?.taxId ? [item.taxId] : []);
  const hasLegacyTax = assignedTaxes.length === 0 && Number(item?.taxPercent) > 0;
  const [taxSelection, setTaxSelection] = useState(hasLegacyTax ? ["legacy"] : assignedTaxes);
  const keepLegacyTax = taxSelection.includes("legacy");
  const taxOptions = [
    ...(hasLegacyTax ? [{ value: "legacy", label: `Existing rate (${Number(item?.taxPercent)}%)` }] : []),
    ...taxes.map((tax) => ({ value: tax.id, label: `${tax.name} (${Number(tax.percent)}%)` })),
  ];
  const selectedTaxLabels = taxOptions.filter(({ value }) => taxSelection.includes(value)).map(({ label }) => label);
  const [price, setPrice] = useState(item?.price ?? "");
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
  const { state, pending, onSubmit } = useFormAction(item ? updateMenuItemAction.bind(null, outletSlug, item.id) : createMenuItemAction.bind(null, outletSlug), initialActionState);
  useEffect(() => {
    if (state.ok) onSaved();
  }, [state.ok, onSaved]);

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
    }} className={cn("flex min-h-full flex-col gap-5", creating && "gap-7 rounded-xl border bg-card p-4 sm:p-6")}>
      <FormInput type="hidden" name="expectedUpdate" value={expectedUpdate} />
      <FormInput type="hidden" name="details" value={JSON.stringify(details)} />
      {hasAttachedVariants && <FormInput type="hidden" name="price" value={price} />}
      {!creating && <div className="flex gap-2 overflow-x-auto border-b pb-2" aria-label="Item settings">
        {sections.map((name) => (
          <Button key={name} type="button" size="sm" variant={section === name ? "default" : "ghost"} aria-pressed={section === name} onClick={() => setSection(name)}>{name}</Button>
        ))}
      </div>}
      {creating && <h2 className="text-base font-semibold">Item details</h2>}
      <div hidden={!creating && section !== "Info"} className={cn("gap-4 sm:grid-cols-2", (creating || section === "Info") && "grid", creating && "lg:grid-cols-3")}>
        <label className={labelClass}>Item name<Input className="mt-1" name="name" defaultValue={item?.name} required={creating} aria-required="true" /></label>
        <label className={labelClass}>Category<FormSelect className={cn(selectClass, "mt-1")} name="categoryId" required defaultValue={item?.categoryId ?? defaultCategoryId ?? ""}>
          <option value="" disabled>Choose a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </FormSelect></label>
        <label className={labelClass}>
          Price (₹)
          <Input className="mt-1" name={hasAttachedVariants ? undefined : "price"} inputMode="decimal"
            value={displayedPrice} readOnly={hasAttachedVariants} onChange={(event) => setPrice(event.target.value)} />
        </label>
        <div className={labelClass}>
          Taxes
          <SearchDropdown aria-label="Taxes" className={cn(selectClass, "mt-1 w-full")} multiple
            groups={[{ options: taxOptions }]} selected={taxSelection}
            summary={selectedTaxLabels.join(", ") || "No tax"}
            onSelect={(value) => setTaxSelection((current) => value === "legacy"
              ? current.includes("legacy") ? [] : ["legacy"]
              : flip(current.filter((id) => id !== "legacy"), value))} />
          <FormInput type="hidden" name="taxIds" value={JSON.stringify(keepLegacyTax ? [] : taxSelection)} />
          <FormInput type="hidden" name="taxId" value={taxSelection.find((id) => id !== "legacy") ?? ""} />
          <FormInput type="hidden" name="taxPercent" value={keepLegacyTax ? item?.taxPercent ?? "0" : "0"} />
        </div>
        <label className={labelClass}>Short code<Input className="mt-1" name="shortCode" maxLength={20} defaultValue={item?.shortCode ?? ""} /></label>
        {!creating && <label className={labelClass}>
          Dine-in QR display name
          <Input className="mt-1" maxLength={160} value={details.displayName ?? ""}
            placeholder={item.name} onChange={(event) => apply({ displayName: event.target.value })} />
          <span className="mt-1 block text-xs text-muted-foreground">Leave blank to use the menu item name.</span>
        </label>}
        <label className={cn(labelClass, "sm:col-span-2", creating && "lg:col-span-3")}>Description<FormTextarea className="mt-1 w-full rounded-md border bg-background p-2" maxLength={600} rows={3} value={details.description ?? ""} onChange={(event) => apply({ description: event.target.value })} /></label>
      </div>
      {(creating || section === "Areas") && (
        <div className={cn("space-y-3", creating && "border-t pt-5")}>
          {creating && <h2 className="text-base font-semibold">Area availability</h2>}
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
      {(creating || section === "Variants") && (
        <section aria-labelledby="item-variants-heading" className={cn("space-y-3", creating && "border-t pt-5")}>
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
      <div className={cn("sticky bottom-0 mt-auto border-t bg-background pt-3", creating && "rounded-b-xl bg-card pb-3")}>
        <Status state={state} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{creating ? (multiple ? "Save and add another" : "Save item") : "Save changes"}</Button></div>
      </div>
    </Form>
  );
}
