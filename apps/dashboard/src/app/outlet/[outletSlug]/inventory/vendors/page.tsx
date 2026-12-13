import { Truck } from "lucide-react";

import { FormPanel } from "@/components/shared/form-parts";
import { EmptyState, PageHeader } from "@/components/shared/page-parts";
import { SupplierForm, SupplierTable } from "@/components/inventory/suppliers";
import { Card, CardContent } from "@ui/card";
import type { ListCtx } from "@/components/shared/list-controls";
import { matchesSearch, paginate, sortRows, type ListSpec } from "@core/lib/list-params";
import { can } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { VendorsData } from "@outlett/types/dashboard/outlet/inventory-vendors";

const vendorSpec = {
  sorts: ["name"],
  defaultSort: "name",
  filters: { state: ["active", "archived"] },
} as const satisfies ListSpec;

export default function VendorsPage() {
  const { outletSlug } = useParams();
  return <DashboardData<VendorsData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/vendors`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: VendorsData }) {
  const { state, rows, ctx, access, items, outletSlug } = payload;
  const digits = state.q.replace(/\D/g, "");
  const filtered = rows.filter((s) => (!state.filters.state || (state.filters.state === "active") === s.active) && (matchesSearch(state.q, s.name, s.phone, s.paymentTerms, s.accountHolder, s.bankName, s.branch, s.ifsc, ...s.items.map((i) => `${i.name} ${i.code}`)) || (digits.length >= 3 && (s.phone ?? "").replace(/\D/g, "").includes(digits))));
  const sorted = sortRows(filtered, { name: (s) => s.name }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec: vendorSpec };
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "supplier:write");
  const choices = items.map((i) => ({ id: i.id, name: i.name, code: i.code, category: i.category }));
  const form = (
    <FormPanel title="New vendor" description="Bank details and the payment QR are visible to your team so they can pay without asking." buttonLabel={rows.length ? "New vendor" : "Add first vendor"}>
      <SupplierForm outletSlug={outletSlug} items={choices} />
    </FormPanel>
  );

  return (
    <>
      <PageHeader title="Vendors" description={`Vendors for all locations in ${access.outletName}, with supplied items, payment terms and payment details.`} />
      {canWrite && rows.length > 0 && <div className="mb-6">{form}</div>}
      {rows.length === 0 ? (
        <Card><CardContent className="p-5"><EmptyState icon={Truck} title="No vendors yet" description="Add your vendors with their bank details and payment QR.">{canWrite && form}</EmptyState></CardContent></Card>
      ) : (
        <SupplierTable outletSlug={outletSlug} suppliers={page.rows} list={list} pageMeta={{ ...page, rows: [] }} items={choices} canWrite={canWrite} />
      )}
    </>
  );
}
