import { HandCoins, Wallet } from "lucide-react";

import { MySalaryLogsButton } from "@/components/salaries/salary-logs";
import { Pagination } from "@/components/shared/list-controls";
import { DataTable, PageHeader, StatCard, Td, Th } from "@/components/shared/page-parts";
import { Card, CardContent } from "@ui/card";
import { Tooltip } from "@ui/tooltip";
import { formatDate, formatINR } from "@core/lib/format";
import { paginate, parseList, type ListSpec } from "@core/lib/list-params";

import { paymentMethodLabels } from "@outlett/validators/salaries";
import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { MySalaryData } from "@outlett/types/dashboard/outlet/my-salary";

const monthLabel = (month: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

const method = (m: string | null) => (m ? paymentMethodLabels[m as keyof typeof paymentMethodLabels] ?? m : "—");

const salaryListSpec = { sorts: ["month"], defaultSort: "month", defaultDir: "desc", defaultSize: 10 } satisfies ListSpec<"month">;

export default function MySalaryPage() {
  const { outletSlug } = useParams();
  return <DashboardData<MySalaryData> path={`outlet/${encodeURIComponent(outletSlug!)}/my-salary`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: MySalaryData }) {
  const { requestedPage, size, months, outletSlug } = payload;
  const state = parseList({ page: requestedPage, size }, salaryListSpec);
  const page = paginate(months, state.page, state.size);
  const salary = months[0]?.salary;
  // Everything still owed: past months not paid yet, plus this month's balance.
  const owed = months.filter((m) => m.status === "UNPAID" && m.balance && Number(m.balance) > 0);
  const overdue = owed.filter((m) => !m.current);

  return (
    <>
      <PageHeader title="Salary" description="Your salary month by month: what was due, advances you took, what you received and when. Ask the owner or accountant if something looks wrong." />

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Monthly salary" value={salary ? formatINR(salary) : "Not set yet"} icon={Wallet} />
        <StatCard
          label="Still to be paid"
          value={formatINR(owed.reduce((t, m) => t + Number(m.balance), 0))}
          icon={HandCoins}
          tone={overdue.length ? "warning" : "success"}
        />
      </div>

      <Card>
        <CardContent className="p-5">
          <DataTable>
            <thead>
              <tr>
                <Th>Month</Th>
                <Th className="text-right">Salary</Th>
                <Th className="text-right">Advances</Th>
                <Th className="text-right">Received</Th>
                <Th className="text-right">Balance</Th>
                <Th>Paid on</Th>
                <Th>Method</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((m) => (
                <tr key={m.month} className="group">
                  <Td className="font-medium">{monthLabel(m.month)}</Td>
                  <Td className="text-right tabular-nums">{m.salary ? formatINR(m.salary, true) : <span className="text-muted-foreground">—</span>}</Td>
                  <Td className="text-right tabular-nums">
                    {m.advances.length === 0 ? <span className="text-muted-foreground">—</span> : (
                      <Tooltip content={m.advances.map((a) => `${formatINR(a.amount, true)} on ${formatDate(a.paidOn)} (${method(a.paymentMethod)})`).join(" · ")}>
                        <span tabIndex={0} className="cursor-help underline decoration-dotted underline-offset-4">{formatINR(m.advance, true)}</span>
                      </Tooltip>
                    )}
                  </Td>
                  <Td className="text-right tabular-nums">{Number(m.received) ? formatINR(m.received, true) : <span className="text-muted-foreground">—</span>}</Td>
                  <Td className="text-right font-medium tabular-nums">{m.balance === null ? <span className="font-normal text-muted-foreground">—</span> : formatINR(m.balance, true)}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{m.paidOn ? formatDate(m.paidOn) : "—"}</Td>
                  <Td className="text-muted-foreground">{method(m.paymentMethod)}</Td>
                  <Td className="text-right"><div className="flex justify-end"><MySalaryLogsButton outletSlug={outletSlug} month={m.month} label={monthLabel(m.month)} /></div></Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <Pagination list={{ state, spec: salaryListSpec }} page={page} noun="months" />
          <p className="mt-3 text-xs text-muted-foreground">Received includes advances. Months not yet paid use your current monthly salary.</p>
        </CardContent>
      </Card>
    </>
  );
}
