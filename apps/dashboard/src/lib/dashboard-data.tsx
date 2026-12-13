import { DashboardSkeleton } from "@/components/app/loading";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router";
import { ApiError, apiJson } from "@outlett/api-client";

export type DashboardRequestState = { isFetching: boolean; error: Error | null; refresh: () => void };

export function DashboardData<T>({ path, children, includeSearch = true }: { path: string; includeSearch?: boolean; children: (data: T, request: DashboardRequestState) => React.ReactNode }) {
  const { search } = useLocation();
  const url = `/api/dashboard/${path}${includeSearch ? search : ""}`;
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["dashboard", path, url],
    queryFn: ({ signal }) => apiJson<T>(url, { signal }),
    placeholderData: (previous, query) => query?.queryKey[1] === path ? previous : undefined,
    retry: (count, failure) => !(failure instanceof ApiError && failure.status < 500) && count < 1,
  });
  if (error instanceof ApiError && error.destination) return <Navigate replace to={error.destination} />;
  if (data !== undefined) return children(data, { isFetching, error, refresh: () => { void refetch(); } });
  if (!error) return <DashboardSkeleton shell={path === "home" || path.endsWith("/session")} />;
  return <div role="alert" className="space-y-2 p-6 text-sm"><p>{error.message}</p><button className="underline" onClick={() => void refetch()}>Try again</button></div>;
}
