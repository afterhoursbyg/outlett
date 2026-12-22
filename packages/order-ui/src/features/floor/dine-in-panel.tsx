import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { postOperation } from "@outlett/api-client";
import { useRouter } from "@outlett/api-client/router";
import type { FloorTable } from "@outlett/types/billing";
import { formatINR } from "@core/lib/format";
import { Button } from "@ui/button";
import { SidePanel } from "@ui/side-panel";
import { billingKeys } from "../../shared/outlet-api";
import { useBilling } from "../../shared/outlet-session";

type Kot = { orderId: string; kotNo: number };

export function DineInPanel({ table, onClose }: { table: FloorTable; onClose: () => void }) {
  const session = useBilling();
  const client = useQueryClient();
  const router = useRouter();
  const [printKot, setPrintKot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ordering = table.dineIn;
  const request = ordering?.pending;

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Try again.");
    } finally {
      await client.invalidateQueries({ queryKey: billingKeys.orders(session) });
      setBusy(false);
    }
  }

  function review(approve: boolean) {
    if (!request) return;
    void run(async () => {
      const result = await postOperation<{ ok: true; data: Kot | null }>("/api/billing/dine-in/review", [session.outletSlug, table.id, request.id, approve, session.mode]);
      if (result.data) {
        const { orderId, kotNo } = result.data;
        router.push(`${session.base}/order/${orderId}${printKot ? `?kot=${kotNo}` : ""}`);
      }
    });
  }

  return <SidePanel open onClose={onClose} title={`Table ${table.name} · Dine-in QR`}>
    {ordering ? <div className="space-y-5">
      {request ? <section className="space-y-3">
        <h3 className="font-semibold">Guest order request</h3>
        <ul className="divide-y rounded-lg border px-3">
          {request.items.map((line) => <li key={`${line.menuItemId}:${line.variantId ?? ""}`} className="flex justify-between gap-3 py-2 text-sm">
            <span>{line.qty} × {line.name}</span><span>{formatINR(Number(line.price) * line.qty, true)}</span>
          </li>)}
        </ul>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={printKot} onChange={(event) => setPrintKot(event.target.checked)} />Print KOT in kitchen</label>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => review(true)}>Confirm and send to kitchen</Button>
          <Button disabled={busy} variant="outline" onClick={() => review(false)}>Reject request</Button>
        </div>
      </section> : <p className="text-sm text-muted-foreground">No request is awaiting review.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div> : <p className="text-sm">Dine-in QR is unavailable for this table.</p>}
  </SidePanel>;
}
