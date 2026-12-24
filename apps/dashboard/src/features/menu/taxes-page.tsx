import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import type { MenuTax, MenuTaxesData } from "@outlett/types/menu";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { Form } from "@ui/form";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { useFormAction } from "@ui/use-form-action";
import { changeMenuTaxAction, createMenuTaxAction } from "@/features/menu/api";
import { initialActionState } from "@/shared/api/action-state";
import { DashboardData } from "@/shared/api/dashboard-data";
import { DeleteButton, labelClass, Status } from "@/shared/ui/form-parts";
import { DataTable, PageHeader, Td, Th } from "@/shared/ui/page-parts";

export default function MenuTaxesPage() {
  const { outletSlug = "" } = useParams();
  return <DashboardData<MenuTaxesData> path={`outlet/${encodeURIComponent(outletSlug)}/menu/taxes`}>
    {(data) => <Taxes key={outletSlug} outletSlug={outletSlug} {...data} />}
  </DashboardData>;
}

function TaxForm({ outletSlug, editing, onClose }: { outletSlug: string; editing?: MenuTax; onClose: () => void }) {
  const { state, pending, onSubmit, formKey } = useFormAction((_, form) => {
    const fields = { name: String(form.get("name") ?? ""), percent: String(form.get("percent") ?? "") };
    return editing ? changeMenuTaxAction(outletSlug, { kind: "update", id: editing.id, ...fields }) : createMenuTaxAction(outletSlug, fields);
  }, initialActionState);
  useEffect(() => {
    if (editing && state.ok) onClose();
  }, [editing, state.ok, onClose]);

  return <Card><CardContent className="p-4">
    <Form key={formKey} onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <label className={`${labelClass} min-w-40 flex-1`}>Tax name
        <Input className="mt-1" name="name" maxLength={80} required defaultValue={editing?.name} />
      </label>
      <label className={`${labelClass} w-32`}>Percentage
        <Input className="mt-1" name="percent" type="number" min="0" max="99.99" step="0.01" required defaultValue={editing?.percent} />
      </label>
      {editing && <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Add tax"}</Button>
    </Form>
    {editing && <p className="mt-2 text-xs text-muted-foreground">Rate changes apply to new order lines. Saved order lines keep their original rate.</p>}
    <Status state={state} />
  </CardContent></Card>;
}

function Taxes({ outletSlug, taxes, canWrite }: MenuTaxesData & { outletSlug: string }) {
  const [editing, setEditing] = useState<MenuTax>();
  return <div className="space-y-5">
    <PageHeader title="Taxes" description="Manage the rates available on menu items." />
    {canWrite && <TaxForm key={editing?.id ?? "new"} outletSlug={outletSlug} editing={editing} onClose={() => setEditing(undefined)} />}
    <Card>
      <CardContent className="p-5">
        <DataTable>
          <thead><tr><Th>Tax name</Th><Th className="text-right">Percentage</Th>{canWrite && <Th className="text-right">Actions</Th>}</tr></thead>
          <tbody>
            {taxes.length ? taxes.map((tax) => <tr key={tax.id}>
              <Td className="font-medium">{tax.name}</Td><Td className="text-right tabular-nums">{Number(tax.percent)}%</Td>
              {canWrite && <Td className="text-right">
                <div className="flex items-start justify-end gap-1">
                  <IconAction label={`Edit ${tax.name}`} icon={Pencil} onClick={() => setEditing(tax)} />
                  <DeleteButton label={`Delete ${tax.name}`} confirmTitle={`Delete ${tax.name}?`}
                    confirmText="A tax can only be deleted after it has been removed from all menu items."
                    action={async () => {
                      try {
                        const result = await changeMenuTaxAction(outletSlug, { kind: "delete", id: tax.id });
                        if (result.ok && editing?.id === tax.id) setEditing(undefined);
                        return result;
                      } catch (error) {
                        return { ...initialActionState, message: error instanceof Error ? error.message : "Could not delete the tax." };
                      }
                    }} />
                </div>
              </Td>}
            </tr>) : <tr><Td colSpan={canWrite ? 3 : 2} className="py-10 text-center text-muted-foreground">No taxes added yet.</Td></tr>}
          </tbody>
        </DataTable>
      </CardContent>
    </Card>
  </div>;
}
