"use client";

import { Loader2, LogOut } from "lucide-react";
import { useState } from "react";

import { authClient } from "@outlett/auth/client";
import { Button } from "@ui/button";
import { notify } from "@ui/toast";

export function SignOutButton({ className, compact = false }: { className?: string; compact?: boolean }) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      size={compact ? "sm" : "default"}
      className={className}
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          const result = await authClient.signOut();
          if (result.error) throw new Error(result.error.message || "Sign-out request failed.");

          const session = await authClient.getSession({
            query: { disableCookieCache: true, disableRefresh: true },
            fetchOptions: { cache: "no-store" },
          });
          if (session.error || session.data !== null) throw new Error("Could not confirm that the session ended.");

          window.location.replace("/sign-in");
        } catch (error) {
          console.error("Billing sign-out failed", error);
          notify("Could not sign out. Try again before leaving this device.", "error");
          setPending(false);
        }
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <LogOut />}
      <span className={compact ? "hidden sm:inline" : undefined}>Sign out</span>
    </Button>
  );
}
