import { QueryForm } from "@/shared/ui/query-form";
import { Banknote, CreditCard, IndianRupee, Percent, ReceiptText, Smartphone, Users, Wallet, XCircle } from "lucide-react";

import { ReportsTabs } from "@/features/reports/reports";
import { DataTable, PageHeader, StatCard, Td, Th } from "@/shared/ui/page-parts";
import { formatDate, formatINR, todayIST } from "@core/lib/format";

import { Button } from "@ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Input } from "@ui/input";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { DayEndData } from "@outlett/types/dashboard/outlet/reports-day-end";

const money = (v: string | number) => formatINR(v, true);

function Line({ icon: Icon, label, value }: { icon: typeof Banknote; label: string; value: string }) {
  return <tr><Td><span className="inline-flex items-center gap-2"><Icon className="size-4 text-muted-foreground" />{label}</span></Td><Td className="text-right tabular-nums">{value}</Td></tr>;
}

function Section({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  const right = (i: number) => i > 0 && (head.length === 3 || i === head.length - 1);
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No settled bills on this day.</p> : (
          <DataTable>
            <thead><tr>{head.map((h, i) => <Th key={h} className={right(i) ? "text-right" : undefined}>{h}</Th>)}</tr></thead>
            <tbody>{rows.map((r, n) => <tr key={n}>{r.map((c, i) => <Td key={i} className={right(i) ? "text-right tabular-nums" : i === 0 ? "font-medium" : undefined}>{c}</Td>)}</tr>)}</tbody>
          </DataTable>
        )}
      </CardContent>
    </Card>
  );
}

export default function DayEndPage() {
  const { outletSlug } = useParams();
  return <DashboardData<DayEndData> path={`outlet/${encodeURIComponent(outletSlug!)}/reports/day-end`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: DayEndData }) {
  const { d, subOutlet, outletSlug } = payload;
  const t = d.totals;
  const average = t.settled ? Number(t.net) / t.settled : 0;

  return (
    <>
      <PageHeader title="Reports" description={`Day end summary for ${subOutlet.name}, ${formatDate(d.date)}. Sales count settled bills only.`}
        actions={
          <QueryForm className="flex items-end gap-2">
            <Input type="date" name="date" aria-label="Business date" defaultValue={d.date} max={todayIST()} className="w-40" />
            <Button type="submit" variant="outline">Show</Button>
          </QueryForm>
        } />
      <ReportsTabs outletSlug={outletSlug} />

      {t.running > 0 && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{t.running} order{t.running === 1 ? " is" : "s are"} still open for this day and not in the sales yet. Settle or cancel {t.running === 1 ? "it" : "them"} to close the day.</p>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Net sales" value={money(t.net)} hint={`Gross ${money(t.gross)}`} icon={IndianRupee} tone="success" />
        <StatCard label="Settled bills" value={String(t.settled)} hint={`Average bill ${money(average)}`} icon={ReceiptText} />
        <StatCard label="Discount given" value={money(t.discount)} icon={Percent} />
        <StatCard label="Cancelled orders" value={String(t.cancelled)} hint={t.cancelled ? `Worth ${money(t.cancelledAmount)}` : undefined} icon={XCircle} tone={t.cancelled ? "warning" : "default"} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Collection</CardTitle></CardHeader>
          <CardContent>
            <DataTable>
              <tbody>
                <Line icon={Banknote} label="Cash" value={money(t.cash)} />
                <Line icon={Smartphone} label="UPI" value={money(t.upi)} />
                <Line icon={CreditCard} label="Card" value={money(t.card)} />
                <Line icon={Wallet} label="Other" value={money(t.other)} />
                <tr className="font-semibold"><Td>Total collected</Td><Td className="text-right tabular-nums">{money(t.collected)}</Td></tr>
                <tr className="text-muted-foreground"><Td>of which tips</Td><Td className="text-right tabular-nums">{money(t.tip)}</Td></tr>
              </tbody>
            </DataTable>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Bill summary</CardTitle></CardHeader>
          <CardContent>
            <DataTable>
              <tbody>
                <tr><Td>Gross sales</Td><Td className="text-right tabular-nums">{money(t.gross)}</Td></tr>
                <tr><Td>Discount</Td><Td className="text-right tabular-nums">− {money(t.discount)}</Td></tr>
                <tr className="font-semibold"><Td>Net sales</Td><Td className="text-right tabular-nums">{money(t.net)}</Td></tr>
                <tr><Td>Tips</Td><Td className="text-right tabular-nums">{money(t.tip)}</Td></tr>
                <tr><Td>KOTs sent</Td><Td className="text-right tabular-nums">{t.kots}</Td></tr>
                <tr><Td><span className="inline-flex items-center gap-2"><Users className="size-4 text-muted-foreground" />Guests (dine in)</span></Td><Td className="text-right tabular-nums">{t.persons || "—"}</Td></tr>
              </tbody>
            </DataTable>
          </CardContent>
        </Card>

        <Section title="By order type" head={["Order type", "Bills", "Net sales"]} rows={d.types.map((r) => [r.type, String(r.bills), money(r.net)])} />
        <Section title="By employee" head={["Taken by", "Bills", "Net sales"]} rows={d.staff.map((r) => [r.name, String(r.bills), money(r.net)])} />
        <Section title="By category" head={["Category", "Qty", "Amount"]} rows={d.categories.map((r) => [r.category, String(r.qty), money(r.amount)])} />
        <Section title="Top 10 items" head={["Item", "Qty", "Amount"]} rows={d.items.map((r) => [r.item, String(r.qty), money(r.amount)])} />
        {d.open.length > 0 && <div className="lg:col-span-2"><Section title="Orders still open" head={["Bill no", "Type", "Table", "Taken by", "Status", "Amount"]} rows={d.open.map((r) => [`#${r.billNo}`, r.type, r.table ?? "—", r.takenBy, r.status, money(r.net)])} /></div>}
      </div>
    </>
  );
}
