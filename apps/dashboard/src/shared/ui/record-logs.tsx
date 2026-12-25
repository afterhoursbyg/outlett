"use client";

import { LoadingRows } from "@ui/skeleton";

import { History } from "lucide-react";
import { useEffect, useState } from "react";

import { loadRecordLogsAction } from "@/shared/api/record-logs";
import { IconAction } from "@ui/icon-action";
import { formatDateTime } from "@core/lib/format";
import { cn } from "@ui/utils";
import type { RecordKind, RecordLog } from "@outlett/types/record-logs";

import { SidePanel } from "@/shared/ui/side-panel";

const logTitles: Partial<Record<RecordKind, string>> = {
  stock: "Stock logs",
  closing: "Closing logs",
  table_changes: "Table history",
  menu_settings: "Menu settings history",
  outlet_activity: "Outlet activity",
};

const dot: Record<RecordLog["tone"], string> = {
  created: "bg-emerald-500",
  edited: "bg-amber-500",
  status: "bg-sky-500",
  deleted: "bg-red-500",
};

function LogsBody({ outletSlug, kind, id }: { outletSlug: string; kind: RecordKind; id: string }) {
  const [logs, setLogs] = useState<RecordLog[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    loadRecordLogsAction(outletSlug, kind, id).then((r) => { if (!live) return; if (r.ok) setLogs(r.logs); else setError(r.message); })
      .catch(() => { if (live) setError("Could not load the logs."); });
    return () => { live = false; };
  }, [outletSlug, kind, id]);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!logs) return <LoadingRows label="Loading change log" count={4} leading />;
  if (logs.length === 0) return <p className="text-sm text-muted-foreground">No changes recorded yet.</p>;
  return (
    <ol className="space-y-5">
      {logs.map((log) => (
        <li key={log.id} className="relative border-l-2 pl-4">
          <span className={cn("absolute -left-[7px] top-1 size-3 rounded-full border-2 border-background", dot[log.tone])} />
          <p className="text-sm font-semibold">{log.title} by {log.actor}</p>
          <p className="text-xs text-muted-foreground">{formatDateTime(log.at)}</p>
          {log.reason && <p className="mt-1 break-words text-xs text-muted-foreground"><span className="font-medium text-foreground">Reason</span> {log.reason}</p>}
          {log.changes.length > 0 && (
            <dl className="mt-2 space-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm">
              {log.changes.map((c, i) => (
                <div key={i} className="grid grid-cols-[8.5rem_1fr] gap-2">
                  <dt className="text-muted-foreground">{c.label}</dt>
                  <dd className="min-w-0 break-words">
                    {c.from !== undefined && c.to !== undefined ? (
                      <><span className="text-muted-foreground line-through decoration-muted-foreground/50">{c.from}</span> <span aria-hidden>→</span><span className="sr-only">changed to</span> <span className="font-medium">{c.to}</span></>
                    ) : (
                      <span className="font-medium">{c.to ?? c.from}</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * "Logs" action for any table row that can be edited: opens the record's
 * change history (who changed what, from what to what, and when) in a side panel.
 */
export function RecordLogsButton({ outletSlug, kind, id, name }: { outletSlug: string; kind: RecordKind; id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const title = logTitles[kind] ?? "Change log";
  return (
    <>
      <IconAction label={kind === "table_changes" || kind === "menu_settings" || kind === "outlet_activity" ? title : "Logs"} icon={History} active={open} aria-haspopup="dialog" onClick={() => setOpen(true)} />
      {open && (
        <SidePanel open onClose={() => setOpen(false)} title={title} subtitle={name}>
          <LogsBody outletSlug={outletSlug} kind={kind} id={id} />
        </SidePanel>
      )}
    </>
  );
}
