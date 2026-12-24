import { DashboardSkeleton } from "@/shared/ui/loading";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router";
import { NotFoundPage } from "@ui/not-found";
import { ApiError, apiJson } from "@outlett/api-client";

export type DashboardRequestState = { isFetching: boolean; error: Error | null; refresh: () => void };

const referencePages = new Set([
  "inventory/categories", "inventory/units", "inventory/raw-materials",
  "inventory/recipes", "inventory/vendors", "menu/categories", "menu/items", "menu/taxes",
]);

export function DashboardData<T>({ path, children, includeSearch = true }: { path: string; includeSearch?: boolean; children: (data: T, request: DashboardRequestState) => React.ReactNode }) {
  const { search } = useLocation();
  const section = path.replace(/^outlet\/[^/]+\//, "");
  const sensitive = ["home", "session", "account/profile", "profile", "admin", "team", "my-salary", "salaries"].includes(section);
  const inventoryBalance = section === "inventory/stock" || section === "inventory/closing";
  const staleTime = sensitive || inventoryBalance ? 0 : referencePages.has(section) ? 60_000 : 15_000;
  const url = `/api/dashboard/${path}${includeSearch ? search : ""}`;
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["dashboard", path, url],
    queryFn: async ({ signal }) => {
      const payload = await apiJson<T>(url, { signal });
      if (payload == null) throw new Error("The dashboard returned an empty or unreadable response.");
      return payload;
    },
    staleTime,
    gcTime: sensitive ? 0 : undefined,
    placeholderData: sensitive ? undefined : (previous, query) => query?.queryKey[1] === path ? previous : undefined,
    retry: (count, failure) => !(failure instanceof ApiError && failure.status < 500) && count < 1,
  });
  if (error instanceof ApiError && error.destination) return <Navigate replace to={error.destination} />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (error instanceof ApiError && error.status < 500 && error.status !== 429) {
    return <p role="alert" className="p-6 text-sm">{error.message}</p>;
  }
  if (data !== undefined) return children(data, { isFetching, error, refresh: () => { void refetch(); } });
  if (!error) return <DashboardSkeleton shell={path === "home" || path.endsWith("/session")} />;
  return <div role="alert" className="space-y-2 p-6 text-sm"><p>{error.message}</p><button className="underline" onClick={() => void refetch()}>Try again</button></div>;
}
