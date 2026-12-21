"use client";

import { Form } from "@ui/form";
import { Check, Loader2, Pencil, Plus, X } from "lucide-react";
import { useState } from "react";

import { initialActionState } from "@/shared/api/action-state";
import {
  createCategoryAction,
  createUnitAction,
  deleteCategoryAction,
  deleteUnitAction,
  renameCategoryAction,
  updateUnitAction,
} from "@/features/inventory/api";
import { Button } from "@ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@ui/card";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { formatDate } from "@core/lib/format";
import { useFormAction } from "@ui/use-form-action";

import { DeleteButton, Status } from "@/shared/ui/form-parts";
import { DataTable, Td, Th } from "@/shared/ui/page-parts";
import { RecordLogsButton } from "@/shared/ui/record-logs";

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/* Categories ------------------------------------------------------------------- */

type CategoryRow = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string | null;
  itemCount: number;
  activeCount: number;
};

function CategoryEditRow({
  outletSlug,
  category,
  canWrite,
}: {
  outletSlug: string;
  category: CategoryRow;
  canWrite: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { state, pending, onSubmit } = useFormAction(
    renameCategoryAction.bind(null, outletSlug, category.id),
    initialActionState,
  );
  const [seen, setSeen] = useState(0);
  if (state.ok && state.at !== seen) {
    setSeen(state.at);
    setEditing(false);
  }

  if (editing) {
    return (
      <tr className="bg-muted/30">
        <Td colSpan={canWrite ? 4 : 3}>
          <Form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
            <Input name="name" defaultValue={category.name} autoFocus className="max-w-xs" aria-label="Category name" required />
            <IconAction type="submit" label="Save" icon={Check} tone="success" pending={pending} />
            <IconAction type="button" label="Cancel" icon={X} onClick={() => setEditing(false)} />
            {!state.ok && state.message && <p className="w-full text-xs text-red-600">{state.message}</p>}
          </Form>
        </Td>
      </tr>
    );
  }
  return (
    <tr className="group">
      <Td className="font-medium">{category.name}</Td>
      <Td className="whitespace-nowrap text-muted-foreground">{formatDate(category.createdAt)}</Td>
      <Td className="whitespace-nowrap text-muted-foreground">{formatDate(category.updatedAt)}</Td>
      {canWrite && (
        <Td className="text-right">
          <div className="flex items-start justify-end gap-2">
            <IconAction label="Rename category" icon={Pencil} onClick={() => setEditing(true)} />
            <RecordLogsButton outletSlug={outletSlug} kind="category" id={category.id} name={category.name} />
            <DeleteButton
              label="Delete category"
              action={() => deleteCategoryAction(outletSlug, category.id)}
              confirmTitle={`Delete the category "${category.name}"?`}
              confirmText="Only empty categories can be deleted. This cannot be undone."
              disabledReason={category.itemCount > 0 ? `${plural(category.itemCount, "raw material")} still in this category` : undefined}
            />
          </div>
        </Td>
      )}
    </tr>
  );
}

export function CategoryManager({
  outletSlug,
  categories,
  canWrite,
}: {
  outletSlug: string;
  categories: CategoryRow[];
  canWrite: boolean;
}) {
  const { state, pending, onSubmit, formKey } = useFormAction(
    createCategoryAction.bind(null, outletSlug),
    initialActionState,
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>
          Group raw materials for reports and stock counts. A category can be deleted
          only when it has no raw materials.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {canWrite && (
          <Form key={formKey} onSubmit={onSubmit} className="space-y-2">
            <div className="flex gap-2">
              <Input
                name="name"
                placeholder="New category, e.g. Dry goods"
                className="max-w-sm"
                required
              />
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : <Plus />}Add
              </Button>
            </div>
            <Status state={state} />
          </Form>
        )}
        {categories.length === 0 ? (
          <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
            No categories yet. Add your first one above.
          </p>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Created on</Th>
                <Th>Modified on</Th>
                {canWrite && <Th className="text-right">Actions</Th>}
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <CategoryEditRow key={c.id} outletSlug={outletSlug} category={c} canWrite={canWrite} />
              ))}
            </tbody>
          </DataTable>
        )}
      </CardContent>
    </Card>
  );
}

/* Units ------------------------------------------------------------------------ */

type UnitRow = {
  id: string;
  name: string;
  symbol: string;
  createdAt: string;
  updatedAt: string | null;
  itemCount: number;
  documentCount: number;
};

function UnitEditRow({
  outletSlug,
  unit,
  canWrite,
}: {
  outletSlug: string;
  unit: UnitRow;
  canWrite: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { state, pending, onSubmit } = useFormAction(
    updateUnitAction.bind(null, outletSlug, unit.id),
    initialActionState,
  );
  const [seen, setSeen] = useState(0);
  if (state.ok && state.at !== seen) {
    setSeen(state.at);
    setEditing(false);
  }
  const blocked =
    unit.itemCount > 0
      ? `${plural(unit.itemCount, "raw material")} use${unit.itemCount === 1 ? "s" : ""} this as the base unit`
      : unit.documentCount > 0
        ? `Used on ${plural(unit.documentCount, "posted line")}`
        : undefined;

  if (editing) {
    return (
      <tr className="bg-muted/30">
        <Td colSpan={canWrite ? 5 : 4}>
          <Form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
            <Input name="symbol" defaultValue={unit.symbol} className="w-24 font-mono" aria-label="Symbol" required autoFocus />
            <Input name="name" defaultValue={unit.name} className="max-w-56" aria-label="Name" required />
            <IconAction type="submit" label="Save" icon={Check} tone="success" pending={pending} />
            <IconAction type="button" label="Cancel" icon={X} onClick={() => setEditing(false)} />
            {!state.ok && state.message && <p className="w-full text-xs text-red-600">{state.message}</p>}
          </Form>
        </Td>
      </tr>
    );
  }
  return (
    <tr className="group">
      <Td>
        <span className="inline-block min-w-12 rounded-md bg-secondary px-2 py-1 text-center font-mono text-sm font-semibold text-secondary-foreground">{unit.symbol}</span>
      </Td>
      <Td className="font-medium">{unit.name}</Td>
      <Td className="whitespace-nowrap text-muted-foreground">{formatDate(unit.createdAt)}</Td>
      <Td className="whitespace-nowrap text-muted-foreground">{formatDate(unit.updatedAt)}</Td>
      {canWrite && (
        <Td className="text-right">
          <div className="flex items-start justify-end gap-2">
            <IconAction label="Edit unit" icon={Pencil} onClick={() => setEditing(true)} />
            <RecordLogsButton outletSlug={outletSlug} kind="unit" id={unit.id} name={`${unit.symbol} · ${unit.name}`} />
            <DeleteButton
              label="Delete unit"
              action={() => deleteUnitAction(outletSlug, unit.id)}
              confirmTitle={`Delete the unit "${unit.symbol}"?`}
              confirmText="Only units that no raw material uses and no purchase recorded can be deleted. This cannot be undone."
              disabledReason={blocked}
            />
          </div>
        </Td>
      )}
    </tr>
  );
}

export function UnitManager({
  outletSlug,
  units,
  canWrite,
}: {
  outletSlug: string;
  units: UnitRow[];
  canWrite: boolean;
}) {
  const { state, pending, onSubmit, formKey } = useFormAction(
    createUnitAction.bind(null, outletSlug),
    initialActionState,
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Units</CardTitle>
        <CardDescription>
          Anything you count or buy in: kg, ml, pc, tray, case. A unit can be
          deleted only when no item uses it as its base unit and no posted
          purchase used it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {canWrite && (
          <Form key={formKey} onSubmit={onSubmit} className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Input
                name="symbol"
                placeholder="kg"
                className="w-24 font-mono"
                aria-label="Symbol"
                required
              />
              <Input
                name="name"
                placeholder="Kilogram"
                className="min-w-40 flex-1"
                aria-label="Name"
                required
              />
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : <Plus />}Add
                unit
              </Button>
            </div>
            <Status state={state} />
          </Form>
        )}
        {units.length === 0 ? (
          <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
            No units yet.
          </p>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Symbol</Th>
                <Th>Name</Th>
                <Th>Created on</Th>
                <Th>Modified on</Th>
                {canWrite && <Th className="text-right">Actions</Th>}
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <UnitEditRow key={u.id} outletSlug={outletSlug} unit={u} canWrite={canWrite} />
              ))}
            </tbody>
          </DataTable>
        )}
      </CardContent>
    </Card>
  );
}
