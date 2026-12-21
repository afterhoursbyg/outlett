"use client";

import { FormInput } from "@ui/form-field";
import { Form } from "@ui/form";
import {
  Banknote,
  Copy,
  Eye,
  Loader2,
  Pencil,
  QrCode,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { initialActionState } from "@/shared/api/action-state";
import {
  createSupplierAction,
  updateSupplierAction,
} from "@/features/inventory/api";
import { apiFetch } from "@outlett/api-client";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { DataTable, Td, Th } from "@/shared/ui/page-parts";
import { Card, CardContent } from "@ui/card";
import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import type { Page } from "@core/lib/list-params";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

import { RowAction } from "@/features/inventory/forms";
import { labelClass, Status } from "@/shared/ui/form-parts";
import { RecordLogsButton } from "@/shared/ui/record-logs";

function SupplierQr({ outletSlug, supplier }: { outletSlug: string; supplier: SupplierView }) {
  const [image, setImage] = useState<{ url: string } | { error: true } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    const path = `/api/dashboard/outlet/${encodeURIComponent(outletSlug)}/inventory/vendors/${supplier.id}/qr`;
    async function load() {
      try {
        const response = await apiFetch(path, { signal: controller.signal });
        const type = response.headers.get("content-type");
        if (!response.ok || !["image/png", "image/jpeg", "image/webp"].includes(type ?? "")) {
          throw new Error("Payment QR unavailable.");
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setImage({ url });
      } catch {
        if (!controller.signal.aborted) setImage({ error: true });
      }
    }
    void load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [outletSlug, supplier.id]);

  if (!image || "error" in image) {
    return <p className="mt-2 text-sm text-muted-foreground">{image ? "Payment QR unavailable." : "Loading payment QR…"}</p>;
  }
  return (
    <a href={image.url} target="_blank" rel="noreferrer" className="mt-2 inline-block" title="Open QR">
      <img src={image.url} alt={`Payment QR for ${supplier.name}`} className="size-40 rounded-lg border bg-white object-contain p-1" />
    </a>
  );
}

export type SupplierView = {
  id: string;
  name: string;
  phone: string | null;
  paymentTerms: string | null;
  accountHolder: string | null;
  bankName: string | null;
  accountNumber: string | null;
  ifsc: string | null;
  branch: string | null;
  hasQr: boolean;
  active: boolean;
  items: { id: string; name: string; code: string }[];
};

type ItemChoice = { id: string; name: string; code: string; category: string };

function MaterialsPicker({
  items,
  selected,
}: {
  items: ItemChoice[];
  selected: string[];
}) {
  const [chosen, setChosen] = useState<Set<string>>(new Set(selected));
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        !q || `${i.code} ${i.name} ${i.category}`.toLowerCase().includes(q),
    );
  }, [items, query]);
  // Codes are monospace, so sizing the column to the longest one (in ch) keeps every name starting at the same place.
  const codeWidth = `${Math.max(5, ...items.map((i) => i.code.length))}ch`;
  const toggle = (id: string) =>
    setChosen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="rounded-lg border">
      {[...chosen].map((id) => (
        <FormInput key={id} type="hidden" name="itemIds" value={id} />
      ))}
      <div className="flex flex-wrap items-center gap-2 border-b p-2">
        <div className="relative min-w-44 flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search raw materials"
            className="h-8 pl-8"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {chosen.size} selected
        </span>
      </div>
      {chosen.size > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b p-2">
          {items
            .filter((i) => chosen.has(i.id))
            .map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => toggle(i.id)}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground"
              >
                {i.name}
                <X className="size-3" />
              </button>
            ))}
        </div>
      )}
      <ul className="max-h-48 overflow-auto p-1">
        {visible.length === 0 && (
          <li className="p-3 text-center text-xs text-muted-foreground">
            No items match.
          </li>
        )}
        {visible.map((i) => (
          <li key={i.id}>
            <label
              className="grid cursor-pointer items-center gap-x-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
              style={{ gridTemplateColumns: `auto ${codeWidth} minmax(0, 1fr) auto` }}
            >
              <FormInput
                type="checkbox"
                checked={chosen.has(i.id)}
                onChange={() => toggle(i.id)}
                className="size-4 accent-[var(--primary)]"
              />
              <span className="text-left font-mono text-xs text-muted-foreground">
                {i.code}
              </span>
              <span className="truncate text-left">{i.name}</span>
              <span className="max-w-40 truncate text-right text-xs text-muted-foreground">
                {i.category}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Create (no `supplier`) or edit a supplier, including bank details and payment QR. */
export function SupplierForm({
  outletSlug,
  items,
  supplier,
  onSaved,
}: {
  outletSlug: string;
  items: ItemChoice[];
  supplier?: SupplierView;
  onSaved?: () => void;
}) {
  const action = supplier
    ? updateSupplierAction.bind(null, outletSlug, supplier.id)
    : createSupplierAction.bind(null, outletSlug);
  const { state, pending, onSubmit, formKey } = useFormAction(
    action,
    initialActionState,
  );
  const [preview, setPreview] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  if (state.ok && state.at !== seen) {
    setSeen(state.at);
    setPreview(null);
  }
  // Tell the parent after the render commits (closing the card from inside render is not allowed).
  useEffect(() => {
    if (state.ok && state.at) onSaved?.();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per successful save

  return (
    <Form
      key={supplier ? supplier.id : formKey}
      onSubmit={onSubmit}
      className="space-y-6"
    >
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={cn(labelClass, "lg:col-span-2")}>
          Name
          <Input
            className="mt-1.5"
            name="name"
            defaultValue={supplier?.name}
            required
          />
        </label>
        <label className={cn(labelClass, "lg:col-span-2")}>
          Phone
          <Input
            className="mt-1.5"
            name="phone"
            type="tel"
            defaultValue={supplier?.phone ?? ""}
          />
        </label>
        <label className={cn(labelClass, "sm:col-span-2 lg:col-span-4")}>
          Payment terms
          <Input
            className="mt-1.5"
            name="paymentTerms"
            defaultValue={supplier?.paymentTerms ?? ""}
            placeholder="e.g. Net 15 days, 50% advance, cash on delivery"
          />
        </label>
        <div className="sm:col-span-2 lg:col-span-4">
          <p className={labelClass}>Raw materials supplied</p>
          <div className="mt-1.5">
            <MaterialsPicker
              items={items}
              selected={supplier?.items.map((i) => i.id) ?? []}
            />
          </div>
        </div>
      </section>

      <section>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Banknote className="size-4 text-primary" />
          Bank transfer details
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>
            Account holder name
            <Input
              className="mt-1.5"
              name="accountHolder"
              defaultValue={supplier?.accountHolder ?? ""}
            />
          </label>
          <label className={labelClass}>
            Account number
            <Input
              className="mt-1.5 font-mono"
              name="accountNumber"
              inputMode="numeric"
              autoComplete="off"
              defaultValue={supplier?.accountNumber ?? ""}
            />
          </label>
          <label className={labelClass}>
            IFSC
            <Input
              className="mt-1.5 font-mono uppercase"
              name="ifsc"
              maxLength={11}
              defaultValue={supplier?.ifsc ?? ""}
              placeholder="HDFC0001234"
            />
          </label>
          <label className={labelClass}>
            Bank name
            <Input
              className="mt-1.5"
              name="bankName"
              defaultValue={supplier?.bankName ?? ""}
            />
          </label>
          <label className={labelClass}>
            Branch
            <Input
              className="mt-1.5"
              name="branch"
              defaultValue={supplier?.branch ?? ""}
            />
          </label>
        </div>
      </section>

      <section>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <QrCode className="size-4 text-primary" />
          Payment QR
        </p>
        <div className="mt-3 flex flex-wrap items-start gap-4">
          {(preview || supplier?.hasQr) && (

            <img
              src={
                preview ??
                `/api/dashboard/outlet/${outletSlug}/inventory/vendors/${supplier!.id}/qr`
              }
              alt="Payment QR"
              className="size-28 rounded-lg border bg-white object-contain p-1"
            />
          )}
          <div className="space-y-2">
            <FormInput
              type="file"
              name="paymentQr"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setPreview(f ? URL.createObjectURL(f) : null);
              }}
              className="block text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-secondary-foreground"
            />
            <p className="text-xs text-muted-foreground">
              PNG, JPEG or WebP, up to 1 MB.
              {supplier?.hasQr &&
                " Uploading a new image replaces the current one."}
            </p>
            {supplier?.hasQr && (
              <label className="flex items-center gap-2 text-sm">
                <FormInput
                  type="checkbox"
                  name="removeQr"
                  className="size-4 accent-[var(--primary)]"
                />
                Remove current QR
              </label>
            )}
          </div>
        </div>
      </section>

      <div className="space-y-3">
        <Status state={state} />
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {supplier ? "Save vendor" : "Add vendor"}
        </Button>
      </div>
    </Form>
  );
}

function CopyValue({
  label,
  value,
  mono = true,
}: {
  label: string;
  value: string | null;
  mono?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-2 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <button
        type="button"
        className={cn(
          "inline-flex items-center gap-1.5 truncate rounded px-1 hover:bg-muted",
          mono && "font-mono",
        )}
        title="Copy"
        onClick={() => {
          navigator.clipboard?.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        {value}
        <Copy
          className={cn(
            "size-3",
            copied ? "text-emerald-600" : "text-muted-foreground",
          )}
        />
      </button>
    </div>
  );
}

function VendorModal({
  outletSlug,
  supplier,
  items,
  canWrite,
  startEditing,
  onClose,
}: {
  outletSlug: string;
  supplier: SupplierView;
  items: ItemChoice[];
  canWrite: boolean;
  startEditing: boolean;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(startEditing);
  const hasBank =
    supplier.accountNumber ||
    supplier.ifsc ||
    supplier.bankName ||
    supplier.accountHolder;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${supplier.name} details`}
    >
      <button
        type="button"
        className="absolute inset-0 bg-foreground/30 backdrop-blur-sm"
        onClick={onClose}
        aria-label="Close"
        tabIndex={-1}
      />
      <div
        className={cn(
          "relative max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-background p-5 shadow-xl sm:rounded-2xl",
          editing ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">
              {supplier.name}{" "}
              {!supplier.active && (
                <Badge variant="outline" className="ml-1">
                  Archived
                </Badge>
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              {supplier.phone ?? "No phone"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canWrite && !editing && (
              <IconAction label="Edit vendor" icon={Pencil} onClick={() => setEditing(true)} />
            )}
            <IconAction label="Close" icon={X} onClick={onClose} />
          </div>
        </div>

        {editing ? (
          <div className="mt-5 border-t pt-5">
            <SupplierForm
              outletSlug={outletSlug}
              items={items}
              supplier={supplier}
              onSaved={() => setEditing(false)}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Banknote className="size-4 text-primary" />
                Bank information
              </p>
              <div className="mt-2 rounded-lg border bg-muted/30 px-3 py-2">
                {hasBank ? (
                  <>
                    <CopyValue
                      label="Account holder"
                      value={supplier.accountHolder}
                      mono={false}
                    />
                    <CopyValue
                      label="Account no."
                      value={supplier.accountNumber}
                    />
                    <CopyValue label="IFSC" value={supplier.ifsc} />
                    <CopyValue
                      label="Bank"
                      value={supplier.bankName}
                      mono={false}
                    />
                    <CopyValue
                      label="Branch"
                      value={supplier.branch}
                      mono={false}
                    />
                  </>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">
                    No bank details yet.
                  </p>
                )}
              </div>
            </div>
            {supplier.hasQr && (
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <QrCode className="size-4 text-primary" />
                  Payment QR
                </p>
                <SupplierQr key={`${outletSlug}:${supplier.id}`} outletSlug={outletSlug} supplier={supplier} />
              </div>
            )}
            <p className="text-sm">
              <span className="text-muted-foreground">Payment terms: </span>
              {supplier.paymentTerms ?? "—"}
            </p>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Raw materials
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {supplier.items.length === 0 ? (
                  <span className="text-sm text-muted-foreground">
                    None selected
                  </span>
                ) : (
                  supplier.items.map((i) => (
                    <span
                      key={i.id}
                      className="rounded-md bg-muted px-2 py-0.5 text-xs"
                    >
                      {i.name}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Vendors as a searchable table; the eye opens a modal with bank information. */
export function SupplierTable({
  outletSlug,
  suppliers,
  list,
  pageMeta,
  items,
  canWrite,
}: {
  outletSlug: string;
  suppliers: SupplierView[];
  list: ListCtx;
  pageMeta: Page<unknown>;
  items: ItemChoice[];
  canWrite: boolean;
}) {
  const [open, setOpen] = useState<{ id: string; edit: boolean } | null>(null);
  const rows = suppliers;
  const current = suppliers.find((s) => s.id === open?.id);

  return (
    <Card>
      <CardContent className="p-5">
        <ListToolbar list={list} placeholder="Search name, raw material or phone" chips={[{ key: "state", title: "Status", options: [{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "archived", label: "Archived" }] }]} />
        <DataTable>
          <thead>
            <tr>
              <SortTh list={list} column="name">Vendor</SortTh>
              <Th>Phone</Th>
              <Th>Raw materials</Th>
              <Th>Payment terms</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <Td
                  colSpan={6}
                  className="py-10 text-center text-muted-foreground"
                >
                  No vendors match.
                </Td>
              </tr>
            )}
            {rows.map((s) => (
              <tr key={s.id} className={cn("group", !s.active && "[&>td:not(:last-child)]:opacity-60")}>
                <Td className="font-medium">{s.name}</Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  {s.phone ?? "—"}
                </Td>
                <Td className="max-w-64">
                  {s.items.length === 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {s.items.slice(0, 3).map((i) => (
                        <span
                          key={i.id}
                          className="rounded-md bg-muted px-1.5 py-0.5 text-xs"
                        >
                          {i.name}
                        </span>
                      ))}
                      {s.items.length > 3 && (
                        <span className="px-1 py-0.5 text-xs text-muted-foreground">
                          +{s.items.length - 3} more
                        </span>
                      )}
                    </span>
                  )}
                </Td>
                <Td className="max-w-48 truncate text-muted-foreground">
                  {s.paymentTerms ?? "—"}
                </Td>
                <Td>
                  {s.active ? <Badge variant="success">Active</Badge> : <Badge variant="outline">Archived</Badge>}
                </Td>
                <Td className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <IconAction
                      label="View vendor and bank details"
                      icon={Eye}
                      onClick={() => setOpen({ id: s.id, edit: false })}
                    />
                    {canWrite && (
                      <IconAction
                        label="Edit vendor"
                        icon={Pencil}
                        onClick={() => setOpen({ id: s.id, edit: true })}
                      />
                    )}
                    {/* Who changed what, and when. Readable by everyone who can see vendors. */}
                    <RecordLogsButton outletSlug={outletSlug} kind="supplier" id={s.id} name={s.name} />
                    {canWrite && (
                      <RowAction
                        kind="supplier"
                        outletSlug={outletSlug}
                        id={s.id}
                        value={!s.active}
                        label={s.active ? "Archive vendor" : "Restore vendor"}
                        icon={s.active ? "archive" : "restore"}
                        tone={s.active ? "warning" : "success"}
                        confirm={
                          s.active
                            ? {
                                title: `Archive ${s.name}?`,
                                description:
                                  "They are moved out of the active vendor list. You can restore them any time.",
                                actionLabel: "Archive",
                                destructive: true,
                              }
                            : undefined
                        }
                      />
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        <Pagination list={list} page={pageMeta} noun="vendors" />
      </CardContent>
      {current && open && (
        <VendorModal
          key={`${current.id}-${open.edit}`}
          outletSlug={outletSlug}
          supplier={current}
          items={items}
          canWrite={canWrite}
          startEditing={open.edit}
          onClose={() => setOpen(null)}
        />
      )}
    </Card>
  );
}
