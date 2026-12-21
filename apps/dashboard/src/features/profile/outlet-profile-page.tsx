import { ProfilePanel } from "@/features/profile/profile-panel";
import { RecordLogsButton } from "@/shared/ui/record-logs";
import { can, roleLabel } from "@outlett/auth/permissions";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { OutletProfileData } from "@outlett/types/dashboard/outlet/profile";

export default function OutletProfilePage() {
  const { outletSlug } = useParams();
  return <DashboardData<OutletProfileData> path={`outlet/${encodeURIComponent(outletSlug!)}/profile`}>{(payload) => (
    <>
      {can(payload.access.role, "audit:read") && (
        <div className="mb-4 flex justify-end">
          <RecordLogsButton outletSlug={payload.access.outletSlug} kind="outlet_activity" id={payload.access.outletId} name={payload.access.outletName} />
        </div>
      )}
      <ProfilePanel user={payload.session.user} role={roleLabel(payload.access.role)} pin={payload.pin} />
    </>
  )}</DashboardData>;
}
