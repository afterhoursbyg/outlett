import { UserRound } from "lucide-react";

import { PasswordForm } from "@/app/account/profile/password-form";
import { ProfileDetails } from "@/components/app/profile-details";
import { PageHeader } from "@/components/shared/page-parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";

import { roleLabel } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { OutletProfileData } from "@outlett/types/dashboard/outlet/profile";

export default function OutletProfilePage() {
  const { outletSlug } = useParams();
  return <DashboardData<OutletProfileData> path={`outlet/${encodeURIComponent(outletSlug!)}/profile`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: OutletProfileData }) {
  const { session, access, pin } = payload;
  return (
    <div className="space-y-6">
      <PageHeader title="Your profile" description="Manage your account credentials." />
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-primary" />Account</CardTitle></CardHeader>
        <CardContent>
          <ProfileDetails rows={[
            { label: "Name", value: session.user.name },
            { label: "Email", value: session.user.email },
            { label: "Role", value: roleLabel(access.role) },
          ]} />
        </CardContent>
      </Card>
      <Card><CardHeader><CardTitle>{pin ? "Change PIN" : "Change password"}</CardTitle><CardDescription>Changing your {pin ? "PIN" : "password"} revokes your other active sessions.</CardDescription></CardHeader><CardContent><PasswordForm pin={pin} /></CardContent></Card>
    </div>
  );
}
