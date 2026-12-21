import { RecordLogsButton } from "@/shared/ui/record-logs";
import { AlertTriangle, FileClock } from "lucide-react";
import Link from "@outlett/api-client/router";

import { RowAction, WastageForm } from "@/features/inventory/forms";
import { FormPanel } from "@/shared/ui/form-parts";
import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import { DataTable, EmptyState, PageHeader, Td, Th } from "@/shared/ui/page-parts";
import { Badge } from "@ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { formatDate, formatINR, formatQty, humanize, todayIST } from "@core/lib/format";

import { wastageReasons } from "@outlett/validators/inventory";
import { can } from "@outlett/auth/permissions";

import { canDecideWastage } from "@outlett/auth/permissions";
import { wastageSpec } from "@core/lib/wastage-list";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { WastageData } from "@outlett/types/dashboard/outlet/inventory-wastage";

export default function WastagePage() {
  const { outletSlug } = useParams();
  return <DashboardData<WastageData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/wastage`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: WastageData }) {
  const { access, ctx, state, settings, subOutlet, items, outletSlug, pending, page } = payload;
  // Staff report wastage for approval and never see costs.
  const forApproval = !can(access.role, "wastage:write") && can(access.role, "wastage:request");
  const canWrite = !ctx.isPlatformAdmin && (can(access.role, "wastage:write") || forApproval);
  const showCost = can(access.role, "stock:cost");
  const canDecide = (staffRequest: boolean) => !ctx.isPlatformAdmin && canDecideWastage(access.role, staffRequest);
  const today = todayIST();
  const threshold = settings?.wastageApprovalThreshold ?? "0";
  const list: ListCtx = { state, spec: wastageSpec };
  const filtered = !!state.q || !!state.filters.status || !!state.filters.reason;
  // Each location writes off only what it can hold: Outlet Store raw materials; sub-outlets what was issued to them, products only with product stock on.
  const productsHere = !subOutlet.outletStock && subOutlet.productStock;
  const itemOptions = items.filter((i) => (i.kind === "PRODUCT" ? productsHere : true) && (subOutlet.outletStock || i.stocked));

  return (
    <>
      <PageHeader title="Wastage" description={forApproval ? `${subOutlet.name}: report spoilage, breakage and other losses. An inventory manager, manager or owner approves each report before it leaves your stock.` : `${subOutlet.name} keeps its own wastage. Cost is snapshotted at the average cost when logged. Staff reports wait for an inventory manager, manager or owner. ${Number(threshold) > 0 ? `Other entries above ${formatINR(threshold)} wait for owner approval.` : "No approval threshold is set for this outlet."}`} />
      {canWrite && (
        <div className="mb-6">
          <FormPanel title={forApproval ? "Report wastage" : "Log wastage"} description="Spoilage, expiry, breakage, samples and staff meals." buttonLabel={forApproval ? "Report wastage" : "Log wastage"}>
            <WastageForm outletSlug={outletSlug} today={today} threshold={threshold} forApproval={forApproval} items={itemOptions.map((i) => ({ id: i.id, name: i.name, code: i.code, baseUnitId: i.baseUnitId, baseUnit: i.baseUnit, avgCost: showCost ? i.avgCost : "0", qtyOnHand: i.qtyOnHand }))} />
          </FormPanel>
        </div>
      )}

      {pending.length > 0 && (
        <Card className="mb-6 border-violet-200">
          <CardHeader><CardTitle className="flex items-center gap-2"><FileClock className="size-4 text-violet-600" />Waiting for approval</CardTitle><CardDescription>Pending at {subOutlet.name}. No stock moves until approved. Staff reports are approved by an inventory manager, manager or owner; larger write-offs by the owner.</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {pending.map((w) => (
                <li key={w.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                  <div className="min-w-0 flex-1"><p className="font-medium">{w.itemName} · {formatQty(w.qtyBase, w.baseUnit)}{w.staffRequest && <Badge variant="outline" className="ml-2">Staff report</Badge>}</p><p className="text-xs text-muted-foreground">{humanize(w.reason)} · {w.createdByName} · {formatDate(w.occurredOn)}{w.note && ` · ${w.note}`}</p></div>
                  {showCost && <p className="font-semibold tabular-nums">{formatINR(w.value, true)}</p>}
                  <RecordLogsButton outletSlug={outletSlug} kind="wastage" id={w.id} name={w.itemName} />
                  {canDecide(w.staffRequest) ? <div className="flex gap-2"><RowAction kind="wastage" outletSlug={outletSlug} id={w.id} value={false} label="Reject" icon="reject" tone="danger" confirm={{ title: `Reject wastage of ${w.itemName}?`, description: "The entry is cancelled and no stock moves.", actionLabel: "Reject", destructive: true }} /><RowAction kind="wastage" outletSlug={outletSlug} id={w.id} value label="Approve and post" icon="approve" tone="success" confirm={{ title: `Approve wastage of ${w.itemName}?`, description: `${formatQty(w.qtyBase, w.baseUnit)} worth ${formatINR(w.value, true)} is taken out of stock. This cannot be undone.`, actionLabel: "Approve and post" }} /></div> : <Badge variant="warning">{w.staffRequest ? "Waiting for a manager" : "Pending owner"}</Badge>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div>
        <Card>
          <CardContent className="p-5">
            {page.total === 0 && !filtered ? <EmptyState icon={AlertTriangle} title="No wastage logged" description="Logged wastage appears here with its value and approval status." /> : (
              <>
                <ListToolbar list={list} placeholder="Search item, person or note" chips={[
                  { key: "status", options: [{ value: "", label: "Any status" }, { value: "POSTED", label: "Posted" }, { value: "PENDING_APPROVAL", label: "Pending" }, { value: "CANCELLED", label: "Rejected" }] },
                  { key: "reason", options: [{ value: "", label: "Any reason" }, ...wastageReasons.map((r) => ({ value: r, label: humanize(r) }))] },
                ]} />
                <DataTable>
                  <thead><tr><SortTh list={list} column="item">Item</SortTh><SortTh list={list} column="reason">Reason</SortTh><SortTh list={list} column="date">Date</SortTh><SortTh list={list} column="qty" className="text-right">Qty</SortTh>{showCost && <SortTh list={list} column="value" className="text-right">Value</SortTh>}<Th>By</Th><SortTh list={list} column="status">Status</SortTh><Th className="text-right">Actions</Th></tr></thead>
                  <tbody>
                    {page.rows.length === 0 && <tr><Td colSpan={showCost ? 8 : 7} className="py-10 text-center text-muted-foreground">No entries match. <Link className="underline" href="?">Clear filters</Link></Td></tr>}
                    {page.rows.map((w) => (
                      <tr key={w.id} className="group">
                        <Td><p className="font-medium">{w.itemName}</p>{w.note && <p className="max-w-64 truncate text-xs text-muted-foreground">{w.note}</p>}</Td>
                        <Td>{humanize(w.reason)}</Td>
                        <Td className="text-muted-foreground">{formatDate(w.occurredOn)}</Td>
                        <Td className="text-right tabular-nums">{formatQty(w.qtyBase, w.baseUnit)}</Td>
                        {showCost && <Td className="text-right tabular-nums">{formatINR(w.value, true)}</Td>}
                        <Td className="text-muted-foreground">{w.createdByName}</Td>
                        <Td><Badge variant={w.status === "POSTED" ? "success" : w.status === "PENDING_APPROVAL" ? "warning" : "outline"}>{w.status === "CANCELLED" ? "Rejected" : humanize(w.status)}</Badge></Td>
                        <Td><div className="flex justify-end"><RecordLogsButton outletSlug={outletSlug} kind="wastage" id={w.id} name={w.itemName} /></div></Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <Pagination list={list} page={page} noun="entries" />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
