import { GuestMenuSkeleton } from "@/shared/ui/loading";
import { useQuery } from "@tanstack/react-query";
import { UtensilsCrossed } from "lucide-react";
import { useParams } from "react-router";
import { ApiError, apiJson } from "@outlett/api-client";
import type { DineInMenu } from "@outlett/types/menu";
import { formatINR } from "@core/lib/format";
import { NotFoundPage } from "@ui/not-found";
import { cn } from "@ui/utils";

export default function GuestMenuPage() {
  const { tableId } = useParams();
  const { data, error } = useQuery({
    queryKey: ["dine-in", tableId],
    queryFn: ({ signal }) => apiJson<DineInMenu>(`/api/dine-in/${encodeURIComponent(tableId ?? "")}`, { signal }),
    retry: false,
    staleTime: 30_000,
  });
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage message="This table’s menu is unavailable." />;
  if (!data) return error
    ? <main className="mx-auto max-w-2xl p-6"><p role="alert">{error.message}</p></main>
    : <GuestMenuSkeleton />;
  const categories = [...new Set(data.items.map((item) => item.category))];
  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-8 sm:px-6">
      <header className="mb-7 rounded-2xl bg-primary px-5 py-6 text-primary-foreground">
        <UtensilsCrossed className="mb-3 size-6" />
        <h1 className="text-2xl font-semibold">{data.outlet}</h1>
        <p className="mt-1 text-sm">{data.location} · Table {data.table}</p>
      </header>
      {categories.length === 0 && <p className="text-muted-foreground">No items are available for this table.</p>}
      {categories.map((category) => <section key={category ?? ""} className="mb-7">
        <h2 className="mb-2 text-lg font-semibold">{category ?? "Other items"}</h2>
        <ul className="divide-y rounded-xl border bg-card px-4">
          {data.items.filter((item) => item.category === category).map(({ id, name, details, price }) => <li key={id} className="space-y-2 py-4">
            <div className="flex justify-between gap-4"><h3 className="font-medium">{details.displayName || name}</h3>{price !== null && <span className="shrink-0 tabular-nums">{formatINR(price, true)}</span>}</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {<span className="inline-flex items-center gap-0.5" aria-label={details.spice === undefined ? "Spice level unspecified" : `Spice level ${details.spice} out of 5`}>
                {[1, 2, 3, 4, 5].map((level) => <span aria-hidden="true" key={level} className={cn("text-sm leading-none", level > (details.spice ?? 0) && "opacity-40 grayscale")}>🌶️</span>)}
              </span>}
            </div>
            {details.description && <p className="text-sm text-muted-foreground">{details.description}</p>}
            {details.variants?.map((variant) => <div key={variant.id} className="flex justify-between gap-4 text-sm text-muted-foreground"><span>{variant.name}</span><span>{formatINR(variant.price, true)}</span></div>)}
          </li>)}
        </ul>
      </section>)}
    </main>
  );
}
