import { UserRound } from "lucide-react";

import { ProfileDetails } from "@/components/app/profile-details";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";

import { PasswordForm } from "./password-form";

import { DashboardData } from "@/lib/dashboard-data";
import type { ProfileData } from "@outlett/types/dashboard/account-profile";

export default function ProfilePage() {
  
  return <DashboardData<ProfileData> path={"account/profile"}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: ProfileData }) {
  const { session, pin } = payload;
  return <main className="min-h-screen bg-secondary/40 px-4 py-10"><div className="mx-auto max-w-xl space-y-6"><div><p className="text-sm font-medium text-primary">Dashboard profile</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Your profile</h1><p className="mt-2 text-muted-foreground">Manage your account credentials.</p></div><Card><CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-primary" />Account</CardTitle></CardHeader><CardContent><ProfileDetails rows={[{ label: "Name", value: session.user.name }, { label: "Email", value: session.user.email }, { label: "Role", value: "Platform Admin" }]} /></CardContent></Card><Card><CardHeader><CardTitle>{pin ? "Change PIN" : "Change password"}</CardTitle><CardDescription>Changing your {pin ? "PIN" : "password"} revokes your other active sessions.</CardDescription></CardHeader><CardContent><PasswordForm pin={pin} /></CardContent></Card></div></main>;
}
