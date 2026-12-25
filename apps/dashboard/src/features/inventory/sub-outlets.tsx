"use client";

import { FormInput } from "@ui/form-field";
import { Form } from "@ui/form";
import { Check, Loader2, MapPin, Pencil, Plus, Power, PowerOff, Settings, Trash2, X } from "lucide-react";
import { Fragment, useState, useTransition } from "react";

import { initialActionState } from "@/shared/api/action-state";
import { createSubOutletAction, deleteSubOutletAction, renameSubOutletAction, setDeliveryAction, setDineInAction, setLiveViewAction, setPickupAction, setProductStockAction, toggleSubOutletAction } from "@/features/inventory/api";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { useConfirm } from "@ui/confirm-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { formatDate } from "@core/lib/format";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

import { Status } from "@/shared/ui/form-parts";
import { DataTable, Td, Th } from "@/shared/ui/page-parts";
import { RecordLogsButton } from "@/shared/ui/record-logs";

type Row = { id: string; name: string; active: boolean; dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean; liveViewEnabled: boolean; productStock: boolean; createdAt: string; updatedAt: string | null };

function ToggleButton({ outletSlug, row }: { outletSlug: string; row: Row }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ask = useConfirm();
  return (
    <span className="inline-flex flex-col items-end">
      <IconAction label={row.active ? "Deactivate sub-outlet" : "Activate sub-outlet"} icon={row.active ? PowerOff : Power} tone={row.active ? "warning" : "success"} pending={pending} onClick={async () => {
        if (row.active && !(await ask({ title: `Deactivate ${row.name}?`, description: "It disappears from the sub-outlet switcher and can no longer receive transfers. Its history is kept and you can activate it again.", actionLabel: "Deactivate", destructive: true }))) return;
        start(async () => { const r = await toggleSubOutletAction(outletSlug, row.id, !row.active); setError(r.ok ? "" : r.message); if (r.ok) notify(r.message); });
      }} />
      {error && <span className="mt-1 max-w-64 text-right text-xs text-red-600">{error}</span>}
    </span>
  );
}

function DeleteButton({ outletSlug, row }: { outletSlug: string; row: Row }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ask = useConfirm();
  return (
    <span className="inline-flex flex-col items-end">
      <IconAction label="Delete sub-outlet" icon={Trash2} tone="danger" pending={pending} onClick={async () => {
        if (!(await ask({ title: `Delete ${row.name}?`, description: "This permanently removes the sub-outlet and its vendors. The shared raw materials, products, categories and units stay. It only works when there is no history (purchases, transfers, wastage, counts, closed days) and no stock. Otherwise deactivate it instead. This cannot be undone.", actionLabel: "Delete", destructive: true }))) return;
        start(async () => { const r = await deleteSubOutletAction(outletSlug, row.id); setError(r.ok ? "" : r.message); if (r.ok) notify(r.message); });
      }} />
      {error && <span className="mt-1 max-w-64 text-right text-xs text-red-600">{error}</span>}
    </span>
  );
}

function SubOutletSetting({ checked, label, description, save }: {
  checked: boolean;
  label: string;
  description: string;
  save: (enabled: boolean) => ReturnType<typeof setDineInAction>;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string; at: number } | null>(null);
  return (
    <div className="space-y-2">
      <label className="flex items-start gap-3 text-sm">
        <FormInput
          type="checkbox"
          checked={checked}
          disabled={pending}
          onChange={(event) => {
            const enabled = event.target.checked;
            start(async () => {
              try {
                const response = await save(enabled);
                setResult(response);
                if (response.ok) notify(response.message);
              } catch (error) {
                setResult({ ok: false, message: error instanceof Error ? error.message : "Could not save the setting.", at: Date.now() });
              }
            });
          }}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        <span>
          <span className="font-medium">{label}</span>
          <span className="mt-0.5 block text-muted-foreground">{description}</span>
        </span>
      </label>
      {result?.message && <Status state={result} />}
    </div>
  );
}

function SubOutletRow({ outletSlug, row }: { outletSlug: string; row: Row }) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const { state, pending, onSubmit } = useFormAction(renameSubOutletAction.bind(null, outletSlug, row.id), initialActionState);
  const [seen, setSeen] = useState(0);
  if (state.ok && state.at !== seen) {
    setSeen(state.at);
    setEditing(false);
  }
  const COLS = 4;
  return (
    <Fragment>
      <tr className={cn("group", (open || editing) && "[&>td]:border-b-0", !row.active && "text-muted-foreground")}>
        <Td>
          <span className="inline-flex items-center gap-2 font-medium text-foreground"><MapPin className="size-4 text-primary" />{row.name}</span>
          {!row.active && <Badge variant="outline" className="ml-2">Inactive</Badge>}
        </Td>
        <Td className="whitespace-nowrap text-muted-foreground">{formatDate(row.createdAt)}</Td>
        <Td className="whitespace-nowrap text-muted-foreground">{formatDate(row.updatedAt)}</Td>
        <Td className="text-right">
          <div className="flex items-start justify-end gap-2">
            <IconAction label={open ? "Hide settings" : "Settings"} icon={Settings} active={open} aria-expanded={open} onClick={() => { setOpen((v) => !v); setEditing(false); }} />
            <IconAction label={editing ? "Close" : "Rename sub-outlet"} icon={Pencil} active={editing} onClick={() => { setEditing((v) => !v); setOpen(false); }} />
            <RecordLogsButton outletSlug={outletSlug} kind="sub_outlet" id={row.id} name={row.name} />
            <ToggleButton outletSlug={outletSlug} row={row} />
            <DeleteButton outletSlug={outletSlug} row={row} />
          </div>
        </Td>
      </tr>
      {(open || editing) && (
        <tr className="bg-muted/30">
          <Td colSpan={COLS} className="px-3 py-4">
            {editing ? (
              <Form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">Rename</span>
                <Input name="name" defaultValue={row.name} className="max-w-xs" aria-label="Sub-outlet name" autoFocus required />
                <IconAction type="submit" label="Save" icon={Check} tone="success" pending={pending} />
                <IconAction type="button" label="Cancel" icon={X} onClick={() => setEditing(false)} />
                {!state.ok && state.message && <p className="w-full text-xs text-red-600">{state.message}</p>}
              </Form>
            ) : (
              <div className="space-y-4">
                <SubOutletSetting checked={row.dineInEnabled} label="Dine-in"
                  description="Enable tables and kitchen order tickets. Turn it off to bill directly from the item screen."
                  save={(enabled) => setDineInAction(outletSlug, row.id, enabled)} />
                <SubOutletSetting checked={row.pickupEnabled} label="Pickup"
                  description="Allow new pickup orders in Billing."
                  save={(enabled) => setPickupAction(outletSlug, row.id, enabled)} />
                <SubOutletSetting checked={row.deliveryEnabled} label="Delivery"
                  description="Allow new delivery orders in Billing."
                  save={(enabled) => setDeliveryAction(outletSlug, row.id, enabled)} />
                <SubOutletSetting checked={row.liveViewEnabled} label="Live view"
                  description="Show Live view in Billing and Pending bills in Captain."
                  save={(enabled) => setLiveViewAction(outletSlug, row.id, enabled)} />
                <SubOutletSetting checked={row.productStock} label="Maintain product-level stock"
                  description="Track finished-product stock separately from raw materials."
                  save={(enabled) => setProductStockAction(outletSlug, row.id, enabled)} />
              </div>
            )}
          </Td>
        </tr>
      )}
    </Fragment>
  );
}

export function SubOutletManager({ outletSlug, rows }: { outletSlug: string; rows: Row[] }) {
  const { state, pending, onSubmit, formKey } = useFormAction(createSubOutletAction.bind(null, outletSlug), initialActionState);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sub-outlets</CardTitle>
        <CardDescription>Each keeps its own stock, vendors, wastage and daily closing. Raw materials, products, categories and units are shared by every sub-outlet, and stock reaches a sub-outlet when Outlet Store issues it. Billers, waiters and staff work in one sub-outlet; other roles see them all.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <Form key={formKey} onSubmit={onSubmit} className="space-y-2">
          <div className="flex gap-2">
            <Input name="name" placeholder="e.g. Maya Sweets" className="max-w-sm" required />
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Plus />}Add sub-outlet</Button>
          </div>
          <Status state={state} />
        </Form>
        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">No sub-outlets yet. Add the first one above.</p>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Created on</Th>
                <Th>Modified on</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>{rows.map((r) => <SubOutletRow key={r.id} outletSlug={outletSlug} row={r} />)}</tbody>
          </DataTable>
        )}
      </CardContent>
    </Card>
  );
}
