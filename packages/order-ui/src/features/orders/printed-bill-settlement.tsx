import { useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { formatINR } from "@core/lib/format";
import { settleSchema, type SettleInput } from "@outlett/validators/billing";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { RadioGroup, RadioGroupItem } from "@ui/radio-group";
import { cn } from "@ui/utils";
import { ErrorNote, Modal } from "../../shared/ui/modal";
import { MODES } from "./order-display";

type PayMode = (typeof MODES)[number][0];
const money = (value: number) => formatINR(value, true);
const round2 = (value: number) => Math.round(value * 100) / 100;

export function PrintedBillSettlement({ total, initialTip, pending, error, onClose, onSettle }: {
  total: number;
  initialTip: string;
  pending: boolean;
  error: string;
  onClose: () => void;
  onSettle: (pay: SettleInput) => void;
}) {
  const [mode, setMode] = useState<PayMode>("cash");
  const [cashReceived, setCashReceived] = useState("");
  const [tip, setTip] = useState(Number(initialTip) ? initialTip : "");
  const due = round2(total + Number(tip));
  const change = round2(Number(cashReceived) - due);
  const cash = mode === "cash";
  const payment = settleSchema.safeParse({
    cash: "", upi: "", card: "", other: "",
    tip,
    [mode]: due.toFixed(2),
  });
  const validCash = /^\d{1,10}(\.\d{1,2})?$/.test(cashReceived) && change >= 0;

  return (
    <Modal title="Settle bill" onClose={() => { if (!pending) onClose(); }}>
      <RadioGroup value={mode} onValueChange={(value: PayMode) => setMode(value)} aria-label="Payment mode" disabled={pending} className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {MODES.map(([key, label]) => (
          <label key={key} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium", mode === key && "border-primary")}>
            <RadioGroupItem value={key} aria-label={label} />
            {label}
          </label>
        ))}
      </RadioGroup>
      <div className="space-y-3">
        {cash ? (
          <>
            <label className="block text-sm font-medium">
              Customer paid (₹)
              <Input className="mt-1" inputMode="decimal" value={cashReceived} placeholder="0" disabled={pending} onChange={(event) => setCashReceived(event.target.value)} />
            </label>
            <dl className="flex min-h-8 items-center justify-between gap-3 text-muted-foreground">
              <dt>Return to customer</dt>
              <dd aria-live="polite" className="font-semibold tabular-nums">{validCash && payment.success ? money(change) : "—"}</dd>
            </dl>
          </>
        ) : (
          <dl className="flex min-h-8 items-center justify-between gap-3 text-muted-foreground">
            <dt>Settlement amount</dt>
            <dd aria-live="polite" className="font-semibold tabular-nums">{payment.success ? money(due) : "—"}</dd>
          </dl>
        )}
        <label className="block text-sm font-medium">
          Tip (₹)
          <Input className="mt-1" inputMode="decimal" value={tip} placeholder="0" disabled={pending} onChange={(event) => setTip(event.target.value)} />
        </label>
        {cash && cashReceived && change < 0 && <p className="text-sm text-muted-foreground">{money(-change)} still to collect.</p>}
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
      <Button
        size="lg"
        className="mt-4 w-full"
        disabled={pending || !payment.success || (cash && !validCash && !(due === 0 && cashReceived === ""))}
        onClick={() => { if (payment.success) onSettle(payment.data); }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Wallet />}
        {payment.success ? `Settle ${money(due)}` : "Settle Bill"}
      </Button>
    </Modal>
  );
}
