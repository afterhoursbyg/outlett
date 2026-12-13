"use client";

import { Loader2, Lock, LockOpen } from "lucide-react";
import { useState, useTransition } from "react";

import { closeDayAction, reopenDayAction } from "@/app/outlet/[outletSlug]/inventory/actions";
import { Button } from "@ui/button";
import { useConfirm } from "@ui/confirm-dialog";
import { notify } from "@ui/toast";

export function CloseDayControls({ outletSlug, date, subOutletName, closed, canClose, canReopen }: { outletSlug: string; date: string; subOutletName: string; closed: boolean; canClose: boolean; canReopen: boolean }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const ask = useConfirm();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) => start(async () => { const r = await fn(); setMessage(r.ok ? null : { ok: false, text: r.message }); if (r.ok) notify(r.message); });

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      {closed ? (
        canReopen && (
          <Button variant="outline" disabled={pending} onClick={async () => { if (await ask({ title: `Reopen ${subOutletName} from ${date}?`, description: "Entries can be dated into this day (and any later closed days) again. Close it again after correcting.", actionLabel: "Reopen day" })) run(() => reopenDayAction(outletSlug, date)); }}>
            {pending ? <Loader2 className="animate-spin" /> : <LockOpen />}Reopen day
          </Button>
        )
      ) : (
        canClose && (
          <Button disabled={pending} onClick={async () => { if (await ask({ title: `Close ${subOutletName} for ${date}?`, description: "Today's closing stock is saved and becomes tomorrow's opening. Nothing can be dated on or before this day afterwards unless an owner reopens it.", actionLabel: "Close day" })) run(() => closeDayAction(outletSlug, date)); }}>
            {pending ? <Loader2 className="animate-spin" /> : <Lock />}Close day
          </Button>
        )
      )}
      {message?.text && <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"}>{message.text}</p>}
    </div>
  );
}
