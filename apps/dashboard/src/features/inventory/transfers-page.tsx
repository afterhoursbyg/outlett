import { RecordLogsButton } from "@/shared/ui/record-logs";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChefHat, Clock, Undo2 } from "lucide-react";
import Link from "@outlett/api-client/router";

import { ListToolbar, Pagination, type ListCtx } from "@/shared/ui/list-controls";
import { EmptyState, PageHeader, StatCard } from "@/shared/ui/page-parts";
import { OutletIssuesSummary } from "@/features/inventory/outlet-issues-summary";
import { IssueResponse, ReturnCheck, TransferDecision, TransferPanel } from "@/features/inventory/transfers";
import { Badge } from "@ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { formatDate, formatDateTime, formatINR, formatQty } from "@core/lib/format";

import { cn } from "@ui/utils";
import { can } from "@outlett/auth/permissions";

import type { TransferRow } from "@outlett/types/transfers";
import { transferSpec } from "@core/lib/transfers-list";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { TransfersData } from "@outlett/types/dashboard/outlet/inventory-transfers";

function Lines({ lines }: { lines: TransferRow["lines"] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {lines.map((l) => <li key={l.code} className="rounded-md bg-muted px-2 py-0.5 text-xs"><span className="font-medium">{l.name}</span> · {formatQty(l.qty, l.unit)}{Number(l.rejected) > 0 && <span className="text-red-700"> · {formatQty(l.rejected, l.unit)} sent back</span>}</li>)}
    </ul>
  );
}

function statusBadge(t: TransferRow) {
  if (t.type === "KITCHEN") return <Badge variant="secondary">Issued</Badge>;
  if (t.status === "DISPATCHED") return <Badge variant="warning">{t.receiver_name ? `Waiting for ${t.receiver_name}` : "Waiting"}</Badge>;
  // Items sent back wait as a return until the store checks them.
  if (t.return_status === "PENDING") return <Badge variant="warning">Return waiting</Badge>;
  if (t.return_status === "DECLINED") return <Badge variant="destructive">Return declined</Badge>;
  if (t.status === "ACCEPTED") return <Badge variant="success">{t.return_status === "CONFIRMED" ? "Partly returned" : "Accepted"}</Badge>;
  if (t.status === "REJECTED") return <Badge variant="destructive">{t.return_status === "CONFIRMED" ? "Returned" : "Rejected"}</Badge>;
  return <Badge variant="outline">{t.status}</Badge>;
}

export default function TransfersPage() {
  const { outletSlug } = useParams();
  return <DashboardData<TransfersData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/transfers`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: TransfersData }) {
  const { admin, ctx, access, subOutlets, subOutlet, open, state, productHere, outletStock, outletSlug, canSend, returns, today, settings, receivers, items, localItems, issues, historyPage } = payload;
  // Outlet Store issues are accepted only by the named receiver; product transfers by anyone allowed to accept.
  const canRespond = (t: TransferRow) => !admin && (t.receiver_id ? t.receiver_id === ctx.userId : can(access.role, "transfer:accept"));
  const destinations = subOutlets.filter((s) => !s.outletStock && s.id !== subOutlet.id);
  const productDestinations = destinations.filter((s) => s.productStock);

  const incoming = open.filter((r) => r.direction === "IN");
  const outgoing = open.filter((r) => r.direction === "OUT");
  const list: ListCtx = { state, spec: transferSpec };
  const filtered = !!state.q || !!state.filters.type || !!state.filters.status;

  return (
    <>
      <PageHeader title="Transfers" description={productHere ? `Issue raw materials from ${outletStock.name} or send products from ${subOutlet.name} to another sub-outlet, and review the transfer log.` : `Issue raw materials from ${outletStock.name} and review the transfer log.`} />

      {open.length > 0 && <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Waiting for you to accept" value={String(incoming.length)} icon={ArrowDownLeft} tone={incoming.length ? "warning" : "default"} hint={`${formatINR(incoming.reduce((s, r) => s + Number(r.value), 0))} on the way to ${subOutlet.name}`} />
        <StatCard label="Sent, not yet accepted" value={String(outgoing.length)} icon={ArrowUpRight} hint={`${formatINR(outgoing.reduce((s, r) => s + Number(r.value), 0))} in transit`} />
      </div>}

      {incoming.length > 0 && (
        <Card className="mb-6 border-amber-200">
          <CardHeader><CardTitle className="flex items-center gap-2"><Clock className="size-4 text-amber-600" />Waiting to be accepted at {subOutlet.name}</CardTitle><CardDescription>Check the goods, then accept to add them to stock, or reject with a reason to send them back.</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {incoming.map((t) => (
                <li key={t.id} className="flex flex-wrap items-start gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium"><span className="font-mono text-xs">{t.transfer_no}</span> · from {t.from_name} <span className="text-muted-foreground">· {formatINR(t.value)}</span></p>
                    <p className="text-xs text-muted-foreground">Sent by {t.created_by_name} · {formatDateTime(t.created_at)}{t.note && ` · ${t.note}`}</p>
                    <Lines lines={t.lines} />
                  </div>
                  <RecordLogsButton outletSlug={outletSlug} kind="transfer" id={t.id} name={t.transfer_no} />
                  {t.receiver_id && t.receiver_id === ctx.userId ? <IssueResponse outletSlug={outletSlug} transferId={t.id} transferNo={t.transfer_no} lines={t.lines} /> : canRespond(t) ? <TransferDecision outletSlug={outletSlug} transferId={t.id} transferNo={t.transfer_no} /> : <Badge variant="warning">{t.receiver_name ? `Waiting for ${t.receiver_name} to accept` : "An inventory manager or owner must accept"}</Badge>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {canSend && returns.length > 0 && (
        <Card className="mb-6 border-amber-200">
          <CardHeader><CardTitle className="flex items-center gap-2"><Undo2 className="size-4 text-amber-600" />Returns waiting to be checked</CardTitle><CardDescription>Items a receiver sent back. Confirm when they are back in Outlet Store; decline if they did not come back, and the sub-outlet keeps them.</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {returns.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium"><span className="font-mono text-xs">{r.transfer_no}</span> · from {r.to_name}{r.receiver_name && <> · {r.receiver_name}</>}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(r.responded_at)}{r.reason && ` · “${r.reason}”`}</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">{r.lines.map((l) => <li key={l.name} className="rounded-md bg-muted px-2 py-0.5 text-xs"><span className="font-medium">{l.name}</span> · {formatQty(l.qty, l.unit)}</li>)}</ul>
                  </div>
                  <RecordLogsButton outletSlug={outletSlug} kind="transfer" id={r.id} name={r.transfer_no} />
                  <ReturnCheck outletSlug={outletSlug} transferId={r.id} transferNo={r.transfer_no} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {canSend && (
        <div className="mb-6">
          <TransferPanel
            key={subOutlet.id}
            outletSlug={outletSlug}
            today={today}
            allowNegative={!!settings?.allowNegativeStock}
            raw={{
              fromName: outletStock.name,
              destinations,
              receivers,
              items: items.filter((i) => i.kind === "RAW_MATERIAL").map((i) => ({ kind: i.kind, id: i.id, code: i.code, name: i.name, category: i.category, unit: i.baseUnit, qtyOnHand: i.qtyOnHand })),
            }}
            product={productHere ? {
              fromName: subOutlet.name,
              destinations: productDestinations,
              items: localItems.filter((i) => i.stocked).map((i) => ({ kind: i.kind, id: i.id, code: i.code, name: i.name, category: i.category, unit: i.baseUnit, qtyOnHand: i.qtyOnHand })),
            } : null}
          />
        </div>
      )}

      {outgoing.length > 0 && (
        <Card className="mb-6">
          <CardHeader><CardTitle>Sent from {subOutlet.name}, waiting</CardTitle><CardDescription>Already out of your stock; they reach the other sub-outlet when accepted, or come back if rejected.</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {outgoing.map((t) => (
                <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="float-right"><RecordLogsButton outletSlug={outletSlug} kind="transfer" id={t.id} name={t.transfer_no} /></div>
                  <p className="font-medium"><span className="font-mono text-xs">{t.transfer_no}</span> · to {t.to_name}{t.receiver_name && <> for {t.receiver_name}</>} <span className="text-muted-foreground">· {formatINR(t.value)} · {formatDateTime(t.created_at)}</span></p>
                  <Lines lines={t.lines} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <OutletIssuesSummary outletSlug={outletSlug} outletName={access.outletName} issues={issues} showLink={false} />
      <Card>
        <CardHeader><CardTitle>Transfer log</CardTitle><CardDescription>Raw material issues from {outletStock.name}, product transfers between sub-outlets, and earlier history.</CardDescription></CardHeader>
        <CardContent>
          {historyPage.total === 0 && !filtered ? <EmptyState icon={ArrowLeftRight} title="No transfers yet" description="Issued stock will appear here with the destination, quantities, date, and issuer." /> : (
            <>
              <ListToolbar list={list} placeholder="Search number, item, person or note" chips={[
                { key: "type", title: "Type", options: [{ value: "", label: "All Types" }, { value: "KITCHEN", label: "Archived kitchen issues" }, { value: "SUB_OUTLET", label: "Sub-outlet issues and transfers" }] },
                { key: "status", title: "Status", options: [{ value: "", label: "Any status" }, { value: "ACCEPTED", label: "Accepted" }, { value: "REJECTED", label: "Rejected" }] },
              ]} sorts={[{ value: "date", label: "Date", dir: "desc" }, { value: "no", label: "Number", dir: "desc" }, { value: "value", label: "Value", dir: "desc" }]} />
              {historyPage.rows.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No transfers match. <Link className="underline" href="?">Clear filters</Link></p>}
              <ul className="divide-y">
              {historyPage.rows.map((t) => (
                <li key={t.id} className="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", t.direction === "KITCHEN" ? "bg-orange-50 text-orange-700" : t.direction === "IN" ? "bg-sky-50 text-sky-700" : "bg-violet-50 text-violet-700")}>
                    {t.direction === "KITCHEN" ? <ChefHat className="size-4" /> : t.direction === "IN" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      <span className="font-mono text-xs">{t.transfer_no}</span> ·{" "}
                      {t.outlet_issue ? `${access.outletName} → ${t.to_name}` : t.direction === "KITCHEN" ? `${t.from_name} → Kitchen` : t.direction === "IN" ? `from ${t.from_name}` : `to ${t.to_name}`}
                      <span className="text-muted-foreground"> · {formatINR(t.value)}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(t.occurred_on)} · {t.created_by_name}
                      {t.receiver_name && !t.responded_by_name && ` · for ${t.receiver_name}`}
                      {t.responded_by_name && t.type === "SUB_OUTLET" && ` · ${t.status === "REJECTED" ? "rejected" : "accepted"} by ${t.responded_by_name}`}
                      {t.rejection_reason && ` · “${t.rejection_reason}”`}
                      {t.note && ` · ${t.note}`}
                    </p>
                    <Lines lines={t.lines} />
                  </div>
                  <div className="flex items-center gap-2">{statusBadge(t)}<RecordLogsButton outletSlug={outletSlug} kind="transfer" id={t.id} name={t.transfer_no} /></div>
                </li>
              ))}
              </ul>
              <Pagination list={list} page={historyPage} noun="transfers" />
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
