import { FormSelect } from "@ui/form-field";
import { DINE_IN_ORIGIN } from "@outlett/types/menu";
import { ExternalLink, QrCode } from "lucide-react";
import { toDataURL } from "qrcode";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { setDineInQrAction } from "@/features/menu/api";
import type { TableRow } from "@outlett/types/billing";
import { Button } from "@ui/button";
import { SidePanel } from "@ui/side-panel";
import { notify } from "@ui/toast";

export function DineInQrSettings({ outletSlug, enabled, tables }: { outletSlug: string; enabled: boolean; tables: TableRow[] }) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState("");
  const [code, setCode] = useState<{ url: string; image: string }>();
  const [pending, start] = useTransition();
  const table = tables.find((row) => row.id === selection) ?? tables[0];
  const url = table && enabled ? new URL(`/dine-in/${table.id}`, import.meta.env.DEV ? window.location.origin : DINE_IN_ORIGIN).href : undefined;

  useEffect(() => {
    if (!open || !url) return;
    let current = true;
    toDataURL(url, { width: 360, margin: 4 }).then((image) => {
      if (current) setCode({ url, image });
    }).catch(() => { if (current) notify("Could not generate the QR code.", "error"); });
    return () => { current = false; };
  }, [open, url]);

  return <>
    <Button variant="outline" size="sm" onClick={() => setOpen(true)}><QrCode />Dine-in QR</Button>
    {createPortal(<SidePanel open={open} onClose={() => setOpen(false)} title="Dine-in QR menu">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">Guests can browse the menu after scanning. Staff can unlock ordering for the table in Billing or Captain.</p>
          <Button type="button" variant={enabled ? "secondary" : "outline"} role="switch" aria-checked={enabled} aria-label="Dine-in QR menu" disabled={pending} onClick={() => start(async () => {
            try {
              const result = await setDineInQrAction(outletSlug, !enabled);
              notify(result.message, result.ok ? "success" : "error");
            } catch (error) {
              notify(error instanceof Error ? error.message : "Could not update Dine-in QR.", "error");
            }
          })}>{enabled ? "On" : "Off"}</Button>
        </div>
        {enabled && <p className="text-sm text-muted-foreground">To turn items or variants off for a dining area, open the item editor and choose Areas.</p>}
        {enabled && (!table ? <p className="text-sm text-muted-foreground">Add an active table in Biller app to generate a code.</p> : <>
          <label className="block text-sm font-medium">Table<FormSelect className="mt-2 w-full rounded-md border bg-background p-2" value={table.id} onChange={(event) => setSelection(event.target.value)}>
            {tables.map((row) => <option key={row.id} value={row.id}>{row.area} · {row.name}</option>)}
          </FormSelect></label>
          {code && code.url === url && <img src={code.image} alt={`Menu QR code for table ${table.name}`} className="mx-auto size-60 max-w-full object-contain" />}
          <div className="flex flex-wrap gap-2">
            {code && code.url === url && <Button asChild variant="outline"><a href={code.image} download={`outlett-table-${table.name}.png`}>Download QR</a></Button>}
            <Button asChild variant="outline"><a href={url} target="_blank" rel="noreferrer"><ExternalLink />Open menu</a></Button>
          </div>
        </>)}
      </div>
    </SidePanel>, document.body)}
  </>;
}
