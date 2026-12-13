import { useLocation } from "react-router";
import { LoadingSkeleton, Skeleton, SkeletonRows } from "@ui/skeleton";
import { DataTable, Td, Th } from "@ui/data-table";
import { cn } from "@ui/utils";

export type OrderLoadingLayout = "floor" | "order" | "bills" | "live" | "items" | "operations" | "settings";
const labels = {
  floor: "Loading tables", order: "Loading order", bills: "Loading orders",
  live: "Loading live orders", items: "Loading item availability", operations: "Loading operations", settings: "Loading settings",
};

function Tiles({ count, className }: { count: number; className: string }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className={cn("flex flex-col justify-center gap-2 rounded-lg border bg-card p-3", className)}>
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-3 w-2/5" />
    </div>
  ));
}

const billColumns = [72, 90, 104, 108, 93, 90, 52, 87, 100, 110, 42];

function BillsTableSkeleton() {
  return <div className="rounded-xl border bg-card py-5">
    <DataTable className="mx-0 px-0">
      <thead><tr>{billColumns.map((width, index) => <Th key={index} className={index === 0 ? "pl-3" : undefined}>
        <Skeleton className="h-4" style={{ width }} />
      </Th>)}</tr></thead>
      <tbody>{Array.from({ length: 7 }, (_, row) => <tr key={row} className="group">
        {billColumns.map((width, index) => <Td key={index} className={index === 0 ? "pl-3" : undefined}>
          <Skeleton className="h-5" style={{ width: Math.round(width * 0.65) }} />
        </Td>)}
      </tr>)}</tbody>
    </DataTable>
  </div>;
}

function FloorSkeleton({ captain, canTake }: { captain: boolean; canTake: boolean }) {
  if (captain) return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-3 sm:px-5">
      {canTake && <div className="flex justify-end gap-2"><Skeleton className="h-9 w-24" /><Skeleton className="h-9 w-24" /></div>}
      <div className="flex gap-2 border-y py-2"><Skeleton className="h-9 w-16" /><Skeleton className="h-9 w-20" /></div>
      <Skeleton className="h-4 w-24" />
      <div className="grid grid-cols-3 gap-2.5 min-[520px]:grid-cols-4 lg:grid-cols-6">
        <Tiles count={12} className="aspect-[1/1.04] min-h-24 items-center rounded-xl border-2" />
      </div>
    </div>
  );
  return <div className="mx-auto w-full max-w-[110rem] space-y-5 p-3 sm:p-5 sm:pt-3">
    <div className="flex flex-wrap items-center gap-2 border-b border-border/40 pb-3">
      <Skeleton className="mr-auto h-5 w-24" />
      {canTake && <><Skeleton className="h-9 w-24" /><Skeleton className="h-9 w-24" /></>}
    </div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b lg:border-b-0">
      <div className="flex h-[38px] items-center gap-3 lg:hidden"><Skeleton className="h-5 w-16" /><Skeleton className="h-5 w-16" /></div>
      <div className="ml-auto flex flex-wrap items-center gap-2 pb-2 lg:pb-0">
        {[0, 1, 2].map((key) => <Skeleton key={key} className="h-5 w-24" />)}
      </div>
    </div>
    <section>
      <Skeleton className="mb-2 h-5 w-24" />
      <div className="grid grid-cols-3 gap-5 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12 xl:gap-[1.125rem]">
        <Tiles count={12} className="aspect-square items-center" />
      </div>
    </section>
  </div>;
}

export function OrderSkeleton({ layout, shell = false, captain = false, canTake = true }: { layout: OrderLoadingLayout; shell?: boolean; captain?: boolean; canTake?: boolean }) {
  const { pathname } = useLocation();
  const newCounterOrder = !captain && pathname.split("/").filter(Boolean).at(-1) === "order";
  return (
    <LoadingSkeleton label={labels[layout]} className="min-w-0 flex-1">
      {shell && <div className="flex h-14 items-center gap-2 border-b px-2 sm:px-4">
        <Skeleton className="size-9" />
        {captain ? <div className="space-y-1"><Skeleton className="h-5 w-24" /><Skeleton className="h-3 w-20" /></div> : <>
          <Skeleton className="mr-1 hidden size-8 md:block" /><Skeleton className="h-9 w-24" /><Skeleton className="h-9 w-24" />
        </>}
        <Skeleton className="ml-auto size-9" />
      </div>}
      {layout === "settings" ? (
        <div className="mx-auto w-full max-w-2xl space-y-3 p-4 sm:p-6">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : layout === "order" && captain ? (
        <div className="mx-auto w-full max-w-6xl space-y-3 px-3 py-3 sm:px-5">
          <div className="flex items-center gap-2"><Skeleton className="size-9" /><Skeleton className="h-5 w-20" /><Skeleton className="ml-auto h-9 w-24" /></div>
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-4 w-20" />
          <div className="grid grid-cols-2 gap-2.5 min-[440px]:grid-cols-3 min-[560px]:grid-cols-4 xl:grid-cols-5"><Tiles count={12} className="min-h-28 rounded-xl" /></div>
        </div>
      ) : layout === "order" ? (
        <div className="lg:flex lg:h-[calc(100dvh-3.5rem)]">
          <div className="min-w-0 flex-1 md:flex">
            <div className="hidden w-44 shrink-0 divide-y border-r bg-background md:block lg:w-52">
              <Tiles count={6} className="h-[45px] rounded-none border-0 bg-background px-4 py-3 [&>:last-child]:hidden" />
            </div>
            <div className="min-h-0 min-w-0 flex-1 lg:flex lg:flex-col">
              <div className="flex items-center gap-2 border-b bg-background px-3 py-2.5 sm:px-4"><Skeleton className="h-6 w-16 lg:hidden" /><Skeleton className="h-9 flex-1" />{!captain && <Skeleton className="hidden h-9 flex-1 lg:block" />}</div>
              <div className="flex h-[41px] items-center gap-2 border-b px-3 md:hidden">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-5 w-20" />)}</div>
              <div className="grid grid-cols-2 gap-2.5 overflow-hidden p-3 pb-24 sm:grid-cols-3 sm:p-4 lg:pb-4 xl:grid-cols-4"><Tiles count={12} className="min-h-20 border-2 [&>:last-child]:hidden" /></div>
            </div>
          </div>
          <div className="hidden w-[33rem] shrink-0 border-l bg-background lg:flex lg:flex-col">
            {newCounterOrder && <div className="grid h-[45px] shrink-0 grid-cols-3 items-center justify-items-center border-b">
              {[0, 1, 2].map((type) => <Skeleton key={type} className="h-5 w-20" />)}
            </div>}
            <div className="flex shrink-0 items-center gap-2 border-b px-4 py-3"><Skeleton className="mr-auto h-6 w-36" /><Skeleton className="size-9" /></div>
            <div className="min-h-0 flex-1 overflow-hidden px-4 py-3"><SkeletonRows count={4} /></div>
            <div className="shrink-0 border-t p-4"><Skeleton className="h-10 w-full" /></div>
          </div>
          <div className="fixed inset-x-3 bottom-3 z-20 flex h-12 items-center gap-3 rounded-xl bg-primary px-4 lg:hidden">
            <Skeleton className="size-5 bg-primary-foreground/25" /><Skeleton className="mr-auto h-5 w-24 bg-primary-foreground/25" /><Skeleton className="h-5 w-16 bg-primary-foreground/25" />
          </div>
        </div>
      ) : layout === "bills" ? <>
        {shell && <>
          <div className="flex h-[75px] items-center gap-2 overflow-hidden border-b px-3 sm:px-5">
            {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-12 w-24 shrink-0 sm:w-32" />)}
          </div>
          <div className="flex items-center justify-between gap-4 px-3 pt-3 sm:px-5 sm:pt-5"><Skeleton className="h-9 w-24" /><Skeleton className="h-9 w-32" /></div>
        </>}
        <div className={shell ? "p-3 sm:px-5" : undefined}><BillsTableSkeleton /></div>
      </> : layout === "floor" ? <FloorSkeleton captain={captain} canTake={canTake} /> : <>
        <div className="flex flex-wrap items-center gap-3 border-b bg-background px-3 py-3 sm:px-5">
          <div className="mr-auto"><Skeleton className="h-7 w-28" />{layout !== "operations" && <Skeleton className="h-5 w-32" />}</div>
          {layout === "items" && <Skeleton className="h-9 w-56" />}
        </div>
        {layout !== "operations" && <div className="flex h-[43px] items-center gap-4 border-b px-3 sm:px-5">
          {[0, 1, 2].map((key) => <Skeleton key={key} className="h-5 w-12" />)}
        </div>}
        <div className="p-3 sm:p-5">
          {layout === "items" && <Skeleton className="mb-2 h-4 w-24" />}
          <div className={cn("grid gap-3 sm:grid-cols-2", layout === "live" ? "xl:grid-cols-4" : layout === "items" ? "gap-2 xl:grid-cols-3" : "lg:grid-cols-4")}>
            {layout === "items" ? Array.from({ length: 8 }, (_, key) => <div key={key} className="flex min-h-[62px] items-center gap-3 rounded-xl border bg-card px-3 py-2.5">
              <div className="flex-1"><Skeleton className="mb-1 h-4 w-28" /><Skeleton className="h-3 w-12" /></div><Skeleton className="h-6 w-11 rounded-full" />
            </div>) : <Tiles count={layout === "operations" ? 6 : 4} className={layout === "operations" ? "h-[78px]" : "h-32"} />}
          </div>
        </div>
      </>}
    </LoadingSkeleton>
  );
}
