import Link from "@outlett/api-client/router";
import { AdminHeader } from "@/shared/ui/admin-header";
import { Button } from "@ui/button";
import { ProfilePanel } from "@/features/profile/profile-panel";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { ProfileData } from "@outlett/types/dashboard/account-profile";

export default function ProfilePage() {
  return (
    <DashboardData<ProfileData> path="account/profile">
      {({ session, pin, platformAdmin }) => (
        <>
          {platformAdmin && <AdminHeader user={session.user} profile />}
          <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6 lg:p-8">
            {platformAdmin && <Button asChild variant="outline"><Link href="/admin">Back to administration</Link></Button>}
            <ProfilePanel user={session.user} role={platformAdmin ? "Platform Admin" : undefined} pin={pin} />
          </main>
        </>
      )}
    </DashboardData>
  );
}
