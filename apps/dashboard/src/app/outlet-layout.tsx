import { DashboardSkeleton } from "@/shared/ui/loading";
import { Suspense, type ComponentProps } from "react";
import { Outlet, useParams } from "react-router";
import { AppShell } from "@/app/app-shell";
import { DashboardData } from "@/shared/api/dashboard-data";

export default function OutletLayout() {
  const { outletSlug } = useParams<{ outletSlug: string }>();
  return (
    <DashboardData<Omit<ComponentProps<typeof AppShell>, "children">> includeSearch={false} path={`outlet/${encodeURIComponent(outletSlug!)}/session`}>
      {(session) => <AppShell key={session.outletSlug} {...session}><Suspense fallback={<DashboardSkeleton />}><Outlet /></Suspense></AppShell>}
    </DashboardData>
  );
}
