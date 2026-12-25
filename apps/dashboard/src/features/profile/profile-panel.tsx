import type { BillingRole } from "@outlett/auth/billing-permissions";
import { AppPinForm } from "@/features/profile/app-pin-form";
import { UserRound } from "lucide-react";

import { PasswordForm } from "@/features/profile/password-form";
import { TwoFactorSettings } from "@/features/profile/two-factor-settings";
import { ProfileDetails } from "@/features/profile/profile-details";
import { PageHeader } from "@/shared/ui/page-parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";

export function ProfilePanel({ user, role, pin, appPins }: {
  user: { name: string; email: string };
  role?: string;
  pin: boolean;
  appPins?: { outletSlug: string; assignments: { role: BillingRole; configured: boolean }[] };
}) {
  return (
    <div className="space-y-6">
      <PageHeader title="Your profile" description="Manage your account credentials." />
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-primary" />Account</CardTitle></CardHeader>
        <CardContent className="px-0">
          <ProfileDetails rows={[
            { label: "Name", value: user.name },
            ...(!pin ? [{ label: "Email", value: user.email }] : []),
            ...(role ? [{ label: "Role", value: role }] : []),
          ]} />
        </CardContent>
      </Card>
      <Card><CardHeader><CardTitle>{pin ? "Change PIN" : "Change password"}</CardTitle><CardDescription>Changing your {pin ? "PIN" : "password"} revokes your other active sessions.</CardDescription></CardHeader><CardContent><PasswordForm pin={pin} /></CardContent></Card>
      {appPins?.assignments.map((assignment) => (
        <Card key={assignment.role}>
          <CardHeader>
            <CardTitle>{assignment.configured ? "Change" : "Set"} {assignment.role === "BILLER" ? "Billing" : "Captain"} PIN</CardTitle>
          </CardHeader>
          <CardContent><AppPinForm outletSlug={appPins.outletSlug} role={assignment.role} /></CardContent>
        </Card>
      ))}
      {!pin && <Card><CardHeader><CardTitle>Two-step verification</CardTitle></CardHeader><CardContent><TwoFactorSettings /></CardContent></Card>}
    </div>
  );
}
