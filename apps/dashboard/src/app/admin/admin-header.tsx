import { ShieldCheck } from "lucide-react";
import { RefreshButton } from "@/components/app/pwa";
import { AccountMenu } from "@/components/app/top-bar";

export function AdminHeader({ user, profile = false }: { user: { name: string; email: string }; profile?: boolean }) {
  const Heading = profile ? "p" : "h1";
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck className="size-5" /></div>
          <div>
            <Heading className="font-semibold">Platform administration</Heading>
            <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton />
          <AccountMenu userName={user.name} roleLabel="Platform Admin" profileHref="/account/profile" />
        </div>
      </div>
    </header>
  );
}
