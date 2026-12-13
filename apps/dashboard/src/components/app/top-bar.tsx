"use client";

import { authClient } from "@outlett/auth/client";
import { LoadingRows } from "@ui/skeleton";

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarX,
  ChevronRight,
  Loader2,
  LogOut,
  PackageX,
  RefreshCw,
  Settings,
  Trash2,
  UndoDot,
  Wallet,
  UserRound,
  X,
} from "lucide-react";
import Link from "@outlett/api-client/router";
import { usePathname } from "@outlett/api-client/router";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";

import { getNotificationsAction } from "@/app/outlet/[outletSlug]/inventory/actions";
import { Button } from "@ui/button";
import { IconAction } from "@ui/icon-action";
import { Tooltip } from "@ui/tooltip";
import { cn } from "@ui/utils";
import type { AppNotification, NotificationKind } from "@outlett/types/notifications";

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
        <Button variant="ghost" size="icon" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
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

const kindIcon: Record<NotificationKind, typeof Bell> = {
  transfer_in: ArrowDownLeft,
  transfer_out: ArrowUpRight,
  transfer_rejected: UndoDot,
  wastage_approval: Trash2,
  salary_request: Wallet,
  out_of_stock: PackageX,
  low_stock: AlertTriangle,
  closing: CalendarX,
};

const toneClass: Record<AppNotification["tone"], string> = {
  action: "bg-secondary text-primary",
  critical: "bg-red-50 text-red-600",
  warning: "bg-amber-50 text-amber-700",
  info: "bg-muted text-muted-foreground",
};

const sections: { title: string; tones: AppNotification["tone"][] }[] = [
  { title: "Needs your action", tones: ["action"] },
  { title: "Stock alerts", tones: ["critical"] },
  { title: "Heads up", tones: ["warning", "info"] },
];

const noopSubscribe = () => () => {};

const rtf = new Intl.RelativeTimeFormat("en-IN", { numeric: "auto" });
function relative(at: string | null) {
  if (!at) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(at) ? new Date(`${at}T00:00:00+05:30`) : new Date(at);
  const mins = Math.round((date.getTime() - Date.now()) / 60000);
  if (Math.abs(mins) < 60) return rtf.format(mins, "minute");
  const hours = Math.round(mins / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
}

/** Bell in the top bar: opens a panel on the right with what needs attention. */
export function NotificationsPanel({ outletSlug, count }: { outletSlug: string; count: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState("");
  const [loading, start] = useTransition();
  const pathname = usePathname();
  const base = `/outlet/${outletSlug}`;

  const load = useCallback(() => start(async () => {
    const r = await getNotificationsAction(outletSlug);
    setItems(r.items);
    setError(r.ok ? "" : r.message);
  }), [outletSlug]);

  // Close on navigation.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) { setSeenPath(pathname); setOpen(false); }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [open]);

  const show = () => { setOpen(true); load(); };
  // The header uses backdrop-blur, which traps fixed children; render the panel on <body>.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  return (
    <>
      <Tooltip content={count ? `Notifications · ${count} need attention` : "Notifications"} side="bottom">
      <Button variant="ghost" size="icon" className="relative" onClick={show} aria-haspopup="dialog" aria-expanded={open}>
        <Bell />
        {count > 0 && <span className="absolute right-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white">{count > 99 ? "99+" : count}</span>}
        <span className="sr-only">Notifications</span>
      </Button>
      </Tooltip>

      {mounted && createPortal(
      <div className={cn("fixed inset-0 z-50", !open && "pointer-events-none")} inert={!open} aria-hidden={!open}>
        <button type="button" tabIndex={-1} aria-label="Close notifications" onClick={() => setOpen(false)} className={cn("absolute inset-0 bg-foreground/20 backdrop-blur-[2px] transition-opacity", ease, open ? "opacity-100" : "opacity-0")} />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
          className={cn("absolute inset-y-0 right-0 flex w-[400px] max-w-[92vw] flex-col border-l bg-background transition-transform will-change-transform", ease, open ? "translate-x-0 shadow-2xl" : "translate-x-full")}
        >
          <header className="flex h-16 shrink-0 items-center gap-2 border-b px-5">
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">Notifications</h2>
              {items && <p className="text-xs text-muted-foreground">{items.length ? `${items.length} notification${items.length === 1 ? "" : "s"}` : "All caught up"}</p>}
            </div>
            <IconAction label="Refresh" icon={RefreshCw} pending={loading} onClick={load} />
            <IconAction label="Close" icon={X} onClick={() => setOpen(false)} />
          </header>

          <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
            {error && <p className="mx-2 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            {items === null ? (
              !error && <LoadingRows label="Loading notifications" count={4} leading />
            ) : items.length === 0 && !error ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><BellOff className="size-5" /></span>
                <p className="mt-4 font-medium">You&apos;re all caught up</p>
                <p className="mt-1 text-sm text-muted-foreground">No transfers to accept, approvals or stock alerts right now.</p>
              </div>
            ) : (
              sections.map(({ title, tones }) => {
                const rows = items.filter((n) => tones.includes(n.tone));
                if (rows.length === 0) return null;
                return (
                  <section key={title} className="mb-4">
                    <h3 className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title} <span className="ml-1 tabular-nums">{rows.length}</span></h3>
                    <ul>
                      {rows.map((n) => {
                        const Icon = kindIcon[n.kind];
                        const when = n.kind === "low_stock" || n.kind === "out_of_stock" ? null : relative(n.at);
                        return (
                          <li key={n.id}>
                            <Link href={`${base}${n.href}`} onClick={() => setOpen(false)} className="group flex gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/70">
                              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", toneClass[n.tone])}><Icon className="size-4" /></span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-baseline gap-2">
                                  <span className="flex-1 text-sm font-medium leading-5">{n.title}</span>
                                  {when && <span className="shrink-0 text-[11px] text-muted-foreground">{when}</span>}
                                </span>
                                <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{n.body}</span>
                              </span>
                              <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })
            )}
          </div>
          <footer className="shrink-0 border-t px-5 py-3 text-xs text-muted-foreground">Live from stock, transfers, approvals and closing. Items clear once they&apos;re dealt with.</footer>
        </aside>
      </div>,
      document.body,
      )}
    </>
  );
}
