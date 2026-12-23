import { useParams } from "react-router";
import { postOperation } from "@outlett/api-client";
import type { MenuTax } from "@outlett/types/menu";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { Form } from "@ui/form";
import { Input } from "@ui/input";
import { useFormAction } from "@ui/use-form-action";
import { initialActionState, type ActionState } from "@/shared/api/action-state";
import { DashboardData } from "@/shared/api/dashboard-data";
import { labelClass, Status } from "@/shared/ui/form-parts";
import { DataTable, PageHeader, Td, Th } from "@/shared/ui/page-parts";

export default function MenuTaxesPage() {
  const { outletSlug = "" } = useParams();
  return <DashboardData<{ taxes: MenuTax[]; canWrite: boolean }> path={`outlet/${encodeURIComponent(outletSlug)}/menu/taxes`}>
    {({ taxes, canWrite }) => <Taxes outletSlug={outletSlug} taxes={taxes} canWrite={canWrite} />}
  </DashboardData>;
}

function Taxes({ outletSlug, taxes, canWrite }: { outletSlug: string; taxes: MenuTax[]; canWrite: boolean }) {
  const { state, pending, onSubmit, formKey } = useFormAction((_, form) =>
    postOperation<ActionState>("/api/dashboard/menu/createMenuTaxAction", [
      outletSlug, { name: form.get("name"), percent: form.get("percent") },
    ]), initialActionState);

  return <div className="space-y-5">
    <PageHeader title="Taxes" description="Add rates that can be selected on menu items and applied during billing." />
    {canWrite && <Card><CardContent className="p-4">
      <Form key={formKey} onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
        <label className={`${labelClass} min-w-40 flex-1`}>Tax name<Input className="mt-1" name="name" maxLength={80} required /></label>
        <label className={`${labelClass} w-32`}>Percentage<Input className="mt-1" name="percent" type="number" min="0" max="99.99" step="0.01" required /></label>
        <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add tax"}</Button>
      </Form>
      <Status state={state} />
    </CardContent></Card>}
    <DataTable className="mx-0" tableClassName="min-w-0">
      <thead><tr><Th>Tax name</Th><Th>Percentage</Th></tr></thead>
      <tbody>
      {taxes.length ? taxes.map((tax) => <tr key={tax.id}><Td>{tax.name}</Td><Td>{Number(tax.percent)}%</Td></tr>) :
        <tr><Td colSpan={2}>No taxes added yet.</Td></tr>}
      </tbody>
    </DataTable>
  </div>;
}
