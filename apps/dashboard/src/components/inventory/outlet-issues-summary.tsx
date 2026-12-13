import Link from "@outlett/api-client/router";

import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { formatINR, formatQty } from "@core/lib/format";

export function OutletIssuesSummary({ outletSlug, outletName, issues, showLink = true }: {
  outletSlug: string;
  outletName: string;
  issues: { id: string; name: string; issues: number; value: string; items: { id: string; name: string; unit: string; qty: string }[] }[];
  showLink?: boolean;
}) {
  return (
    <Card className="my-6">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Stock issued this month</CardTitle>
          <CardDescription>From {outletName} to its sub-outlets, valued at cost.</CardDescription>
        </div>
        {showLink && <Button asChild size="sm" variant="ghost"><Link href={`/outlet/${outletSlug}/inventory/transfers`}>Transfer log</Link></Button>}
      </CardHeader>
      <CardContent>
        {issues.length === 0 ? <p className="text-sm text-muted-foreground">No stock issued this month.</p> : (
          <ul className="divide-y">
            {issues.map((row) => (
              <li key={row.id} className="py-2 text-sm">
                <details>
                  <summary className="cursor-pointer">
                    <span>{row.name} <span className="text-muted-foreground">· {row.issues} {row.issues === 1 ? "issue" : "issues"}</span></span>
                    <span className="float-right pl-2 font-medium tabular-nums">{formatINR(row.value)}</span>
                  </summary>
                  <ul className="mt-2 space-y-1 pl-4 text-muted-foreground">
                    {row.items.map((item) => <li key={item.id} className="flex justify-between gap-3"><span>{item.name}</span><span>{formatQty(item.qty, item.unit)}</span></li>)}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
