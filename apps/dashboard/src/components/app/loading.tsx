import { cn } from "@ui/utils";
import { useLocation } from "react-router";
import { LoadingSkeleton, Skeleton, SkeletonRows, TableSkeleton } from "@ui/skeleton";

export function GuestMenuSkeleton() {
  return (
    <LoadingSkeleton label="Loading menu" className="mx-auto min-h-dvh max-w-2xl px-4 py-8 sm:px-6">
      <div className="mb-7 rounded-2xl bg-primary px-5 py-6">
        <Skeleton className="mb-3 size-6 bg-primary-foreground/25" />
        <Skeleton className="h-8 w-48 max-w-full bg-primary-foreground/25" />
        <Skeleton className="mt-1 h-5 w-32 bg-primary-foreground/25" />
      </div>
      {[0, 1].map((group) => <div key={group} className="mb-7 space-y-2">
        <Skeleton className="h-7 w-28" />
        <div className="rounded-xl border bg-card px-4">{[0, 1, 2].map((row) => <div key={row} className="space-y-2 border-b py-4 last:border-b-0"><div className="flex justify-between gap-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-6 w-12" /></div><Skeleton className="h-5 w-20" /></div>)}</div>
      </div>)}
    </LoadingSkeleton>
  );
}

function DashboardStats({ count, className }: { count: number; className: string }) {
  return <div className={cn("grid gap-4", className)}>
    {Array.from({ length: count }, (_, index) => <div key={index} className="rounded-xl border bg-card p-5">
      <div className="flex items-start justify-between gap-3"><Skeleton className="h-5 w-24" /><Skeleton className="size-8 rounded-lg" /></div>
      <Skeleton className="mt-2 h-8 w-20" />
    </div>)}
  </div>;
}

function DashboardPanel({ form = false }: { form?: boolean }) {
  return <div className="space-y-4 rounded-xl border bg-card p-5">
    <Skeleton className="h-5 w-32" />
    {form ? <><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-32" /></> : <SkeletonRows count={3} />}
  </div>;
}

function MenuItemsSkeleton() {
  return <div className="-m-4 flex flex-col bg-card sm:-m-6 lg:-m-8 lg:h-[calc(100dvh-4rem)] lg:flex-row">
    <div className="flex shrink-0 flex-col border-b bg-muted/30 lg:w-72 lg:border-b-0 lg:border-r">
      <div className="space-y-3 border-b px-4 py-4"><Skeleton className="h-6 w-28" /><Skeleton className="h-9 w-full" /></div>
      <div className="max-h-64 space-y-1 overflow-hidden p-3">
        {Array.from({ length: 5 }, (_, index) => <div key={index} className="flex h-11 items-center justify-between px-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-5 w-7 rounded-full" /></div>)}
      </div>
    </div>
    <div className="flex min-h-[32rem] min-w-0 flex-1 flex-col">
      <div className="flex min-h-16 shrink-0 flex-wrap items-center gap-2 border-b px-5 py-2">
        <Skeleton className="mr-auto h-7 w-24" /><Skeleton className="h-8 w-24" /><Skeleton className="h-8 w-28" /><Skeleton className="h-8 w-20" />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-5 py-3">
        <Skeleton className="h-9 w-64 max-w-full" /><Skeleton className="h-9 w-28" /><Skeleton className="h-9 w-28" />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden"><TableSkeleton rows={9} columns={7} className="rounded-none border-0" /></div>
      <div className="flex shrink-0 items-center justify-between border-t px-5 py-3"><Skeleton className="h-5 w-24" /><Skeleton className="h-8 w-28" /></div>
    </div>
  </div>;
}

const statLayouts: Record<string, { count: number; className: string }> = {
  "": { count: 4, className: "sm:grid-cols-2 xl:grid-cols-4" },
  "reports/day-end": { count: 4, className: "sm:grid-cols-2 xl:grid-cols-4" },
  sales: { count: 4, className: "sm:grid-cols-2 lg:grid-cols-4" },
  salaries: { count: 3, className: "sm:grid-cols-3" },
  "my-salary": { count: 2, className: "sm:grid-cols-2" },
  "inventory/reports": { count: 4, className: "sm:grid-cols-2 lg:grid-cols-4" },
  "inventory/stock": { count: 3, className: "sm:grid-cols-3" },
  "inventory/closing": { count: 3, className: "sm:grid-cols-3" },
  "inventory/purchases": { count: 1, className: "max-w-sm" },
};

const tableColumns: Record<string, number> = {
  "menu/categories": 4, "inventory/categories": 3, "inventory/units": 4,
  "inventory/vendors": 5, "inventory/recipes": 4, "inventory/products": 7,
  "inventory/raw-materials": 7, team: 5, "my-salary": 7, salaries: 7,
  "inventory/closing": 7, "inventory/purchases": 7, "inventory/reports": 7,
  "inventory/transfers": 7, "inventory/wastage": 7, "inventory/stock": 7,
};

function DashboardContent({ page }: { page: string }) {
  if (page === "menu/items" || page === "menu") return <MenuItemsSkeleton />;
  const stats = statLayouts[page];
  const reports = page.startsWith("reports/");
  const catalog = page === "reports/all";
  const split = page === "" || page === "reports/day-end";
  return <>
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0"><Skeleton className="h-8 w-48 max-w-full sm:h-[35px]" /><Skeleton className="mt-1 h-5 w-80 max-w-full" /></div>
      {(page === "" || page === "reports/day-end" || page === "inventory/stock" || page === "biller-app") && <Skeleton className="h-9 w-36" />}
    </div>
    <div className="space-y-6">
      {(reports || page === "biller-app") && <div className="flex gap-3 overflow-hidden border-b pb-2"><Skeleton className="h-8 w-24 shrink-0" /><Skeleton className="h-8 w-24 shrink-0" /></div>}
      {stats && <DashboardStats {...stats} />}
      {page === "profile" || page === "sub-outlets" ? <><DashboardPanel /><DashboardPanel form /></>
        : split ? <div className={cn("grid gap-6", page === "" ? "xl:grid-cols-[1.6fr_1fr]" : "lg:grid-cols-2")}><DashboardPanel /><DashboardPanel /></div>
        : catalog ? <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className="divide-y rounded-xl border bg-card lg:w-72 lg:shrink-0">
            {[0, 1, 2, 3, 4].map((group) => <div key={group} className="flex items-center gap-3 px-4 py-3.5"><Skeleton className="size-4" /><Skeleton className="mr-auto h-5 w-24" /><Skeleton className="h-4 w-6" /></div>)}
          </div>
          <div className="min-w-0 flex-1 space-y-6">
            <div className="rounded-xl border bg-card p-3"><Skeleton className="h-9 w-full max-w-md" /></div>
            <div className="space-y-2 rounded-xl border bg-card p-5"><Skeleton className="h-6 w-28" /><Skeleton className="h-5 w-48" /><div className="grid h-36 place-items-center"><Skeleton className="h-16 w-40" /></div></div>
          </div>
        </div>
        : <div className="space-y-4">
          <div className="flex flex-wrap gap-2"><Skeleton className="h-9 w-52" /><Skeleton className="h-9 w-24" /></div>
          <TableSkeleton columns={tableColumns[page] ?? 5} />
        </div>}
    </div>
  </>;
}

export function DashboardSkeleton({ shell = false }: { shell?: boolean }) {
  const { pathname } = useLocation();
  if (pathname.startsWith("/dine-in/")) return <GuestMenuSkeleton />;
  const path = pathname.replace(/\/+$/, "");
  if (path === "/sign-in") return (
    <LoadingSkeleton label="Loading sign-in" className="grid min-h-screen place-items-center bg-secondary/50 px-4 py-10 [&>div]:w-full [&>div]:max-w-md">
      <div className="mb-7 flex h-10 items-center justify-center gap-3"><Skeleton className="size-10 rounded-xl" /><Skeleton className="h-9 w-24" /></div>
      <div className="rounded-xl border bg-card p-6">
        <Skeleton className="mb-3 size-10" /><Skeleton className="h-6 w-40" /><Skeleton className="mt-1 h-5 w-3/4" />
        <Skeleton className="mt-6 h-5 w-20" /><Skeleton className="mt-2 h-9 w-full" /><Skeleton className="mt-4 h-9 w-full" />
      </div>
    </LoadingSkeleton>
  );
  if (path === "/admin") return <LoadingSkeleton label="Loading administration" className="min-h-screen bg-secondary/30">
    <div className="border-b bg-background"><div className="mx-auto flex max-w-7xl items-center gap-3 px-5 py-4"><Skeleton className="size-10" /><Skeleton className="h-10 w-44" /><Skeleton className="ml-auto h-9 w-24" /></div></div>
    <div className="mx-auto max-w-7xl space-y-6 p-5 lg:p-8"><DashboardStats count={3} className="sm:grid-cols-3" /><DashboardPanel form /><DashboardPanel /></div>
  </LoadingSkeleton>;
  if (path === "/account/profile") return <LoadingSkeleton label="Loading profile" className="min-h-screen bg-secondary/40 px-4 py-10 [&>div]:mx-auto [&>div]:max-w-xl [&>div]:space-y-6">
    <div className="space-y-2"><Skeleton className="h-5 w-32" /><Skeleton className="h-9 w-44" /><Skeleton className="h-6 w-64 max-w-full" /></div>
    <DashboardPanel /><DashboardPanel form />
  </LoadingSkeleton>;

  const page = path.split("/").slice(3).join("/");
  return <LoadingSkeleton label="Loading dashboard">
    {shell ? <div className="flex min-h-dvh">
      <div className="hidden w-64 shrink-0 space-y-4 border-r bg-sidebar p-4 lg:block">
        <Skeleton className="h-9 w-32" /><Skeleton className="h-12 w-full" /><SkeletonRows count={7} leading />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex h-16 items-center gap-2 border-b px-4 sm:px-6">
          <Skeleton className="size-9 lg:hidden" /><Skeleton className="hidden h-5 w-32 lg:block" />
          <Skeleton className="ml-auto size-9" /><Skeleton className="size-9" /><Skeleton className="size-9 rounded-full" />
        </div>
        <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8"><DashboardContent page={page} /></div>
      </div>
    </div> : <DashboardContent page={page} />}
  </LoadingSkeleton>;
}
