import { ChevronLeft, ChevronRight, Layers, Loader2, Pencil, Plus, Search } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { useParams } from "react-router";

import { changeMenuVariantAction } from "@/features/menu/api";
import { initialActionState } from "@/shared/api/action-state";
import { DashboardData } from "@/shared/api/dashboard-data";
import { DeleteButton, Status, labelClass, selectClass } from "@/shared/ui/form-parts";
import { DataTable, EmptyState, PageHeader, Td, Th } from "@/shared/ui/page-parts";
import { RecordLogsButton } from "@/shared/ui/record-logs";
import { matchesSearch, paginate } from "@core/lib/list-params";
import type { MenuVariantsData } from "@outlett/types/dashboard/outlet/menu-variants";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { Form } from "@ui/form";
import { FormSelect } from "@ui/form-field";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { SidePanel } from "@ui/side-panel";
import { notify } from "@ui/toast";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

type VariantsData = Extract<MenuVariantsData, { view: "main" }>;
type Variant = VariantsData["variants"][number];

export default function MenuVariantsPage() {
  const { outletSlug } = useParams();
  return (
    <DashboardData<MenuVariantsData> path={`outlet/${encodeURIComponent(outletSlug!)}/menu/variants`}>
      {(data) => data.view === "restricted" ? (
        <>
          <PageHeader title="Menu variants" />
          <EmptyState icon={Layers} title={`${data.subOutlet.name} has no menu`} description="Switch to a sub-outlet from the location picker to manage menu variants." />
        </>
      ) : <VariantsView data={data} />}
    </DashboardData>
  );
}

function VariantForm({ outletSlug, variant, onClose }: {
  outletSlug: string; variant?: Variant; onClose: () => void;
}) {
  const { state, pending, onSubmit } = useFormAction(async (_, form) => {
    return changeMenuVariantAction(outletSlug, {
      kind: "save", id: variant?.id ?? null, name: String(form.get("name") ?? ""),
    });
  }, initialActionState);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state.ok, onClose]);

  return (
    <Form onSubmit={onSubmit} className="space-y-4">
      <label className={labelClass}>Variant name<Input className="mt-1.5" name="name" maxLength={80} required defaultValue={variant?.name} /></label>
      <Status state={state} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{variant ? "Save changes" : "Add variant"}</Button>
      </div>
    </Form>
  );
}

function VariantStatus({ outletSlug, variant, canWrite }: { outletSlug: string; variant: Variant; canWrite: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={variant.active}
      aria-label={`Enable ${variant.name}`}
      disabled={!canWrite || pending}
      onClick={() => start(async () => {
        try {
          const active = !variant.active;
          const result = await changeMenuVariantAction(outletSlug, { kind: "status", id: variant.id, active });
          if (result.ok) notify(`Variant ${variant.name} marked ${active ? "active" : "inactive"}.`);
          else notify(result.message, "error");
        } catch {
          notify("Could not change variant status.", "error");
        }
      })}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60", variant.active ? "bg-primary" : "bg-muted-foreground/30")}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", variant.active ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

function VariantsView({ data }: { data: VariantsData }) {
  const { outletSlug, variants, canWrite } = data;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [editor, setEditor] = useState<{ variant?: Variant } | null>(null);
  const shown = paginate(variants.filter((variant) =>
    matchesSearch(search.trim(), variant.name) && (status === "all" || variant.active === (status === "active")),
  ), page, size);

  return (
    <>
      <PageHeader title="Menu variants" actions={canWrite && <Button onClick={() => setEditor({})}><Plus />Add variant</Button>} />
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Search variants" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search variant name" className="w-64 max-w-full pl-9" />
            </div>
            <FormSelect aria-label="Status" className={cn(selectClass, "mt-0 w-auto")} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="all">All items</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </FormSelect>
          </div>
          <DataTable>
            <thead><tr><Th>Variant name</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>
              {shown.rows.length === 0 && <tr><Td colSpan={3} className="py-10 text-center text-muted-foreground">
                {variants.length ? "No variants match these filters." : "No variants yet."}
              </Td></tr>}
              {shown.rows.map((variant) => (
                <tr key={variant.id}>
                  <Td className="font-medium">{variant.name}</Td>
                  <Td><VariantStatus outletSlug={outletSlug} variant={variant} canWrite={canWrite} /></Td>
                  <Td>
                    <div className="flex items-start justify-end gap-2">
                      <RecordLogsButton outletSlug={outletSlug} kind="menu_variant" id={variant.id} name={variant.name} />
                      {canWrite && <>
                        <IconAction label="Edit variant" icon={Pencil} onClick={() => setEditor({ variant })} />
                        <DeleteButton label="Delete variant" confirmTitle={`Delete “${variant.name}”?`} confirmText="This removes the variant from the catalog."
                          action={() => changeMenuVariantAction(outletSlug, { kind: "delete", id: variant.id })} />
                      </>}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span className="tabular-nums">{shown.total ? `${shown.from}–${shown.to} of ${shown.total}` : "0 variants"}</span>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2">Rows
                <FormSelect className={cn(selectClass, "mt-0 w-auto")} value={size} onChange={(event) => { setSize(Number(event.target.value)); setPage(1); }}>
                  {[25, 50, 100].map((value) => <option key={value} value={value}>{value}</option>)}
                </FormSelect>
              </label>
              <IconAction label="Previous page" icon={ChevronLeft} disabled={shown.page === 1} onClick={() => setPage(shown.page - 1)} />
              <IconAction label="Next page" icon={ChevronRight} disabled={shown.page === shown.pageCount} onClick={() => setPage(shown.page + 1)} />
            </div>
          </div>
        </CardContent>
      </Card>
      <SidePanel open={editor !== null} title={editor?.variant ? "Edit variant" : "Add variant"} onClose={() => setEditor(null)}>
        {editor && <VariantForm outletSlug={outletSlug} variant={editor.variant} onClose={() => setEditor(null)} />}
      </SidePanel>
    </>
  );
}
