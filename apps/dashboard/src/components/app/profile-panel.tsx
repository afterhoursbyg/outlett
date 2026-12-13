import { UserRound } from "lucide-react";

import { PasswordForm } from "@/app/account/profile/password-form";
import { ProfileDetails } from "@/components/app/profile-details";
import { PageHeader } from "@/components/shared/page-parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";

export function ProfilePanel({ user, role, pin }: { user: { name: string; email: string }; role?: string; pin: boolean }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Your profile" description="Manage your account credentials." />
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-primary" />Account</CardTitle></CardHeader>
        <CardContent>
          <ProfileDetails rows={[
            { label: "Name", value: user.name },
            { label: "Email", value: user.email },
            ...(role ? [{ label: "Role", value: role }] : []),
          ]} />
        </CardContent>
      </Card>
      <Card><CardHeader><CardTitle>{pin ? "Change PIN" : "Change password"}</CardTitle><CardDescription>Changing your {pin ? "PIN" : "password"} revokes your other active sessions.</CardDescription></CardHeader><CardContent><PasswordForm pin={pin} /></CardContent></Card>
    </div>
  );
}
