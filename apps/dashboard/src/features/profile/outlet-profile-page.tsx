import { ProfilePanel } from "@/features/profile/profile-panel";
import { roleLabel } from "@outlett/auth/permissions";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { OutletProfileData } from "@outlett/types/dashboard/outlet/profile";

export default function OutletProfilePage() {
  const { outletSlug } = useParams();
  return <DashboardData<OutletProfileData> path={`outlet/${encodeURIComponent(outletSlug!)}/profile`}>{(payload) => (
    <ProfilePanel user={payload.session.user} role={roleLabel(payload.access.role)} pin={payload.pin} appPins={{ outletSlug: payload.access.outletSlug, assignments: payload.appPins }} />
  )}</DashboardData>;
}
