"use client";

import { Check, Loader2, Pencil, Plus, X } from "lucide-react";
import { Fragment, useEffect, useState, useTransition } from "react";

import { initialActionState } from "@/app/outlet/[outletSlug]/inventory/action-state";
import { deleteTableAction, saveTableAction, toggleTableAction } from "@/app/outlet/[outletSlug]/biller-app/actions";
import { DeleteButton, FormPanel, Status, labelClass } from "@/components/shared/form-parts";
import { DataTable, Td, Th } from "@/components/shared/page-parts";
import type { TableRow } from "@outlett/types/billing";
import { Button } from "@ui/button";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

function TableForm({ outletSlug, table, areas, onSaved }: { outletSlug: string; table?: TableRow; areas: string[]; onSaved?: () => void }) {
  const { state, pending, onSubmit, formKey } = useFormAction(saveTableAction.bind(null, outletSlug, table?.id ?? null), initialActionState);
  useEffect(() => {
    if (state.ok && state.at) onSaved?.();
  }, [state.ok, state.at]); // eslint-disable-line react-hooks/exhaustive-deps -- once per successful save
  return (
    <form key={table ? table.id : formKey} onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className={labelClass}>
          Area
          <Input className="mt-1.5" name="area" list="table-areas" defaultValue={table?.area ?? areas[0] ?? "Main"} placeholder="Main" maxLength={60} />
          <datalist id="table-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
        </label>
        <label className={labelClass}>
          Table name or number
          <Input className="mt-1.5" name="name" defaultValue={table?.name} placeholder="1" maxLength={40} required autoFocus={!!table} />
        </label>
        <Button disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : table ? <Check /> : <Plus />}{table ? "Save" : "Add table"}</Button>
      </div>
      <Status state={state} />
    </form>
  );
}

function TableSwitch({ outletSlug, table, canWrite }: { outletSlug: string; table: TableRow; canWrite: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={table.active}
      aria-label={table.active ? `Turn table ${table.name} off` : `Turn table ${table.name} on`}
      disabled={!canWrite || pending}
      onClick={() => start(async () => { const r = await toggleTableAction(outletSlug, table.id, !table.active); notify(r.message); })}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60", table.active ? "bg-primary" : "bg-muted-foreground/30")}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", table.active ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

/** Areas and tables of the current sub-outlet, as the billing app shows them. */
export function TablesManager({ outletSlug, tables, canWrite }: { outletSlug: string; tables: TableRow[]; canWrite: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const areas = [...new Set(tables.map((t) => t.area))];
  return (
    <div className="space-y-4">
      {canWrite && <FormPanel title="New table" description="Tables appear in the billing app grouped by area." buttonLabel="Add table"><TableForm outletSlug={outletSlug} areas={areas} /></FormPanel>}
      <DataTable>
        <thead>
          <tr><Th>Table</Th><Th>Area</Th><Th>Status</Th>{canWrite && <Th className="text-right">Actions</Th>}</tr>
        </thead>
        <tbody>
          {tables.length === 0 && <tr><Td colSpan={canWrite ? 4 : 3} className="py-10 text-center text-muted-foreground">No tables yet. Add the first one to take dine-in orders. Pick Up works without tables.</Td></tr>}
          {tables.map((t) => (
            <Fragment key={t.id}>
              <tr className={cn(!t.active && "opacity-60")}>
                <Td className="font-medium">{t.name}</Td>
                <Td className="text-muted-foreground">{t.area}</Td>
                <Td><TableSwitch outletSlug={outletSlug} table={t} canWrite={canWrite} /></Td>
                {canWrite && (
                  <Td className="text-right">
                    <div className="flex items-start justify-end gap-2">
                      <IconAction label={editing === t.id ? "Cancel" : "Edit table"} icon={editing === t.id ? X : Pencil} onClick={() => setEditing(editing === t.id ? null : t.id)} />
                      <DeleteButton label="Delete table" action={() => deleteTableAction(outletSlug, t.id)} confirmTitle={`Delete table ${t.name}?`} confirmText="Tables that already have bills can't be deleted; turn them off instead." />
                    </div>
                  </Td>
                )}
              </tr>
              {editing === t.id && <tr className="bg-muted/40"><Td colSpan={4}><TableForm outletSlug={outletSlug} table={t} areas={areas} onSaved={() => setEditing(null)} /></Td></tr>}
            </Fragment>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}
