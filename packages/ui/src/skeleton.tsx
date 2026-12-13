import type { ComponentProps, ReactNode } from "react";
import { cn } from "@ui/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-accent motion-reduce:animate-none", className)}
      {...props}
    />
  );
}

export function LoadingSkeleton({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={className} role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

export function SkeletonRows({ count = 5, leading = false }: { count?: number; leading?: boolean }) {
  return (
    <div className="divide-y">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex items-start gap-3 py-3">
          {leading && <Skeleton className="size-9 shrink-0 rounded-lg" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={index % 2 ? "h-3.5 w-3/5" : "h-3.5 w-2/5"} />
            <Skeleton className="h-3 w-4/5" />
          </div>
          <Skeleton className="mt-0.5 h-3 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function LoadingRows({ label, count, leading }: { label: string; count?: number; leading?: boolean }) {
  return <LoadingSkeleton label={label}><SkeletonRows count={count} leading={leading} /></LoadingSkeleton>;
}

export function TableSkeleton({ rows = 7, columns = 5, className }: { rows?: number; columns?: number; className?: string }) {
  return (
    <div className={cn("divide-y overflow-hidden rounded-lg border bg-card", className)}>
      {Array.from({ length: rows + 1 }, (_, row) => (
        <div key={row} className={cn("flex gap-4 px-3 py-4 sm:px-4", row === 0 && "bg-muted/50")}>
          {Array.from({ length: columns }, (_, col) => (
            <div key={col} className={cn("min-w-0 flex-1", col > 2 && "hidden sm:block")}>
              <Skeleton className={cn("h-3", (row + col) % 3 === 0 ? "w-4/5" : "w-1/2")} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
