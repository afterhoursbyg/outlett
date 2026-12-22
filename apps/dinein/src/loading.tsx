import { LoadingSkeleton, Skeleton } from "@ui/skeleton";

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
