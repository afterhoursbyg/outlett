import { ShieldAlert } from "lucide-react";

import { SignOutButton } from "../../components/sign-out";
import type { BillingAppMode } from "@outlett/auth/billing-permissions";


export default function NoAccessPage({ mode }: { mode: BillingAppMode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-secondary/40 px-4">
      <div className="w-full max-w-sm rounded-2xl border bg-background p-6 text-center shadow-sm">
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-400/12 dark:text-amber-300"><ShieldAlert className="size-6" /></span>
        <h1 className="mt-4 text-lg font-semibold">{mode === "captain" ? "Captain" : "Billing"} access required</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ask an outlet owner to add you as {mode === "captain" ? "a Waiter / Captain" : "a Biller"} and grant permissions in Dashboard → Billing.</p>
        <div className="mt-5"><SignOutButton className="w-full" /></div>
      </div>
    </main>
  );
}
