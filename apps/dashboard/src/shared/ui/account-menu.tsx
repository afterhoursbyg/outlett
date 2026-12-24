import { useEffect, useRef, useState } from "react";
import { Loader2, LogOut, Settings, UserRound } from "lucide-react";
import Link from "@outlett/api-client/router";
import { authClient } from "@outlett/auth/client";
import { Button, menuTriggerClass } from "@ui/button";
import { Tooltip } from "@ui/tooltip";
import { cn } from "@ui/utils";

const ease = "duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none";

function initials(name: string) {
  return name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

/** Settings icon in the top bar: a small menu with the profile link and sign out. */
export function AccountMenu({ userName, roleLabel, profileHref }: { userName: string; roleLabel: string; profileHref: string }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); window.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <Tooltip content="Settings" side="bottom">
        <Button variant="ghost" size="icon" className={menuTriggerClass} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
          <Settings className={cn("transition-transform", ease, open && "rotate-45")} /><span className="sr-only">Settings</span>
        </Button>
      </Tooltip>
      <div
        role="menu"
        inert={!open}
        className={cn(
          "absolute right-0 top-full z-40 mt-2 w-64 origin-top-right rounded-xl border bg-popover p-1.5 shadow-xl transition-[opacity,transform]",
          ease,
          open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0",
        )}
      >
        <div className="flex items-center gap-3 px-2.5 py-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{initials(userName)}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{userName}</p>
            <p className="truncate text-xs text-muted-foreground">{roleLabel}</p>
          </div>
        </div>
        <div className="my-1 h-px bg-border" />
        <Link role="menuitem" href={profileHref} onClick={() => setOpen(false)} className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
          <UserRound className="size-4 text-muted-foreground" />Profile
        </Link>
        <button
          role="menuitem"
          type="button"
          disabled={signingOut}
          onClick={async () => {
            setSigningOut(true);
            setSignOutError("");
            try {
              const { error } = await authClient.signOut();
              if (error) throw new Error(error.message || "Sign out failed");
              window.location.replace("/sign-in");
            } catch {
              setSignOutError("Could not log out. Try again.");
              setSigningOut(false);
            }
          }}
          className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-red-600 transition-colors hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-none disabled:opacity-60"
        >
          {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}Log out
        </button>
        {signOutError && <p role="alert" className="px-2.5 pb-1 text-xs text-red-600">{signOutError}</p>}
      </div>
    </div>
  );
}
