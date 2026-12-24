import { ArrowLeft, ChevronDown, Eye } from "lucide-react";
import { useState } from "react";
import Link from "@outlett/api-client/router";
import { useParams, useSearchParams } from "react-router";

import { RecentOrderSales } from "@/features/billing/sales-statistics";
import { DashboardData } from "@/shared/api/dashboard-data";
import { labelClass, selectClass } from "@/shared/ui/form-parts";
import { DataTable, PageHeader, Td, Th } from "@/shared/ui/page-parts";
import { formatDateTime, formatINR, formatQty, todayIST } from "@core/lib/format";
import { paginate } from "@core/lib/list-params";
import type { DashboardOrderRow } from "@outlett/types/billing";
import type { DashboardOrdersData } from "@outlett/types/dashboard/outlet/orders";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { Form } from "@ui/form";
import { FormSelect } from "@ui/form-field";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { PaginationBar } from "@ui/pagination";
import { SidePanel } from "@ui/side-panel";

const orderTypes = { DINE_IN: "Dine in", TAKEAWAY: "Pick Up", DELIVERY: "Delivery" } as const;
const statuses = {
  OPEN: ["Running", "warning"], BILLED: ["Bill printed", "default"],
  SETTLED: ["Settled", "success"], CANCELLED: ["Cancelled", "destructive"],
} as const;
const paymentModes = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["other", "Other"]] as const;

function paymentLabel(order: DashboardOrderRow) {
  return paymentModes.filter(([key]) => Number(order[key]) > 0).map(([, label]) => label).join(" + ") || "—";
}

export default function DashboardOrdersPage() {
  const { outletSlug } = useParams();
  return (
    <DashboardData<DashboardOrdersData> path={`outlet/${encodeURIComponent(outletSlug!)}/orders`}>
      {(data) => data.view === "main" ? <OrdersView data={data} /> : (
        <>
          <PageHeader title="Orders" />
          <p className="text-sm text-muted-foreground">{data.location} has no orders. Switch to a dining location.</p>
        </>
      )}
    </DashboardData>
  );
}

function OrdersView({ data }: { data: Extract<DashboardOrdersData, { view: "main" }> }) {
  const [params, setParams] = useSearchParams();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedOrder = data.orders.find(({ id }) => id === selected);
  const filtered = data.orders.filter((order) =>
    (!type || order.type === type) && (!status || order.status === status)
    && (!orderNo.trim() || String(order.orderNo).includes(orderNo.trim())));
  const visible = paginate(filtered, page, 25);
  const total = filtered.reduce((sum, order) => sum + (order.status === "CANCELLED" ? 0 : Math.round(Number(order.total) * 100)), 0);
  const today = todayIST();

  return (
    <>
      <PageHeader title="Orders" description={data.location} actions={
        <Button asChild variant="outline"><Link href={`/outlet/${data.outletSlug}?salesDate=${data.range.from}&salesEnd=${data.range.to}`}><ArrowLeft />Dashboard</Link></Button>
      } />
      <div className="space-y-5">
        <Card>
          <CardContent className="p-4 sm:p-5">
            <details open className="group">
              <summary className="mb-4 flex cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
                <span>Last 15 days of settled sales</span>
                <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground group-open:rotate-180" />
              </summary>
              <RecentOrderSales summary={data.trend} />
            </details>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-5">
            <Form key={`${data.range.from}:${data.range.to}`} className="flex flex-wrap items-end gap-3"
              validate={(form) => String(form.get("from")) > String(form.get("to")) ? { to: "End date must be on or after the start date." } : {}}
              onSubmit={(form) => {
              const next = new URLSearchParams(params);
              next.set("salesDate", String(form.get("from")));
              next.set("salesEnd", String(form.get("to")));
              setPage(1);
              setParams(next, { preventScrollReset: true });
            }}>
              <label className={labelClass}>Start date<Input type="date" name="from" className="mt-1.5" required max={today} defaultValue={data.range.from} /></label>
              <label className={labelClass}>End date<Input type="date" name="to" className="mt-1.5" required max={today} defaultValue={data.range.to} /></label>
              <Button type="submit" variant="outline">Apply dates</Button>
            </Form>
            <div className="flex flex-wrap items-end gap-3">
              <label className={labelClass}>Order type<FormSelect value={type} className={selectClass} onChange={(event) => { setType(event.target.value); setPage(1); }}>
                <option value="">All Order Types</option>
                {Object.entries(orderTypes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </FormSelect></label>
              <label className={labelClass}>Status<FormSelect value={status} className={selectClass} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
                <option value="">All Statuses</option>
                {Object.entries(statuses).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
              </FormSelect></label>
              <label className={labelClass}>Order number<Input className="mt-1.5 w-36" type="search" inputMode="numeric" value={orderNo} placeholder="Search orders" onChange={(event) => { setOrderNo(event.target.value); setPage(1); }} /></label>
              <div className="ml-auto whitespace-nowrap text-sm text-muted-foreground">Grand total <strong className="ml-1 text-foreground tabular-nums">{formatINR(total / 100, true)}</strong></div>
            </div>
            <DataTable tableClassName="min-w-[68rem]">
              <thead><tr><Th>Order</Th><Th>Type</Th><Th>Customer</Th><Th>Taken by</Th><Th>Items</Th><Th className="text-right">Subtotal</Th><Th className="text-right">Tax</Th><Th className="text-right">Discount</Th><Th className="text-right">Total</Th><Th>Payment</Th><Th>Status</Th><Th>Created</Th><Th className="text-right">Actions</Th></tr></thead>
              <tbody>
                {visible.rows.length === 0 && <tr><Td colSpan={13} className="py-10 text-center text-muted-foreground">No orders match these filters.</Td></tr>}
                {visible.rows.map((order) => {
                  const [statusLabel, tone] = statuses[order.status];
                  return (
                    <tr key={order.id}>
                      <Td className="font-semibold tabular-nums">#{order.orderNo}</Td>
                      <Td>{orderTypes[order.type]}{order.tableName && <span className="block text-xs text-muted-foreground">Table {order.tableName}</span>}</Td>
                      <Td>{order.customerName || "—"}</Td>
                      <Td>{order.createdByName}</Td>
                      <Td><span className="line-clamp-2 min-w-36 max-w-52">{order.lines.map((line) => line.name).join(", ") || "—"}</span></Td>
                      <Td className="whitespace-nowrap text-right tabular-nums">{formatINR(order.subtotal, true)}</Td>
                      <Td className="whitespace-nowrap text-right tabular-nums">{formatINR(order.tax, true)}</Td>
                      <Td className="whitespace-nowrap text-right tabular-nums">{formatINR(order.discount, true)}</Td>
                      <Td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatINR(order.total, true)}</Td>
                      <Td>{paymentLabel(order)}</Td>
                      <Td><Badge variant={tone}>{statusLabel}</Badge></Td>
                      <Td className="whitespace-nowrap text-muted-foreground">{formatDateTime(order.createdAt)}</Td>
                      <Td className="text-right"><IconAction label={`View order ${order.orderNo}`} icon={Eye} onClick={() => setSelected(order.id)} /></Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
            <PaginationBar page={visible} noun="orders" renderPage={(target, props) => <button type="button" {...props} onClick={() => setPage(target)} />} />
          </CardContent>
        </Card>
      </div>
      <SidePanel open={!!selectedOrder} onClose={() => setSelected(null)} title={selectedOrder ? `Order #${selectedOrder.orderNo}` : "Order"}>
        {selectedOrder && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{formatDateTime(selectedOrder.createdAt)} · {selectedOrder.createdByName}</p>
            <ul className="divide-y rounded-lg border px-3">
              {selectedOrder.lines.map((line, index) => <li className="py-2 text-sm" key={index}>{formatQty(line.qty)} × {line.name}</li>)}
            </ul>
            <p className="font-semibold">Total {formatINR(selectedOrder.total, true)}</p>
          </div>
        )}
      </SidePanel>
    </>
  );
}
