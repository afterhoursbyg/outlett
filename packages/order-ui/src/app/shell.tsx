"use client";

import { FormInput, FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import {
  ClipboardList,
  Loader2,
  Menu,
  Radio,
  ReceiptText,
  ScrollText,
  Search,
  Settings,
  SlidersHorizontal,
  ToggleRight,
  X,
  type LucideIcon,
} from "lucide-react";
import { DiningTableIcon } from "@ui/dining-table-icon";
import Link from "@outlett/api-client/router";
import { usePathname, useRouter } from "@outlett/api-client/router";
import { useEffect, useState, useTransition } from "react";

import { findOrderAction } from "../features/orders/api";
import { switchSubOutletAction } from "./outlet-api";
import { SignOutButton } from "../features/auth/sign-out";
import { useBilling } from "../shared/outlet-session";
import { Button } from "@ui/button";
import { notify } from "@ui/toast";
import { cn } from "@ui/utils";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  show: boolean;
  drawerOnly?: boolean;
  match?: (path: string) => boolean;
};

/** The screens a person can open, in drawer order. The same list feeds the counter top bar. */
function useNav() {
  const { base, can, dineInEnabled, liveViewEnabled, mode } = useBilling();
  const items: NavItem[] = [
    {
      href: base,
      label: mode === "captain" ? "All tables" : "Billing",
      icon: dineInEnabled ? DiningTableIcon : ReceiptText,
      show: true,
      match: (p) => p === base || p.startsWith(`${base}/order`),
    },
    {
      href: `${base}/operations`,
      label: "Operations",
      icon: SlidersHorizontal,
      show: mode === "pos",
    },
    {
      href: `${base}/items`,
      label: "Item on/off",
      icon: ToggleRight,
      show: can("menu:onoff"),
      drawerOnly: true,
    },
    {
      href: `${base}/live`,
      label: mode === "captain" ? "Pending bills" : "Live view",
      icon: Radio,
      show: liveViewEnabled,
    },
    {
      href: `${base}/bills`,
      label: "Orders",
      icon: ScrollText,
      show: can("bill:reports"),
      drawerOnly: true,
    },
    {
      href: `${base}/settings`,
      label: "Settings",
      icon: Settings,
      show: mode === "captain",
      drawerOnly: true,
    },
  ];
  return items.filter((i) => i.show);
}

const isActive = (item: NavItem, path: string) =>
  item.match ? item.match(path) : path.startsWith(item.href);

export function BillingShell({ children }: { children: React.ReactNode }) {
  const session = useBilling();
  const { base, mode, subOutlet, can } = session;
  const pathname = usePathname();
  const router = useRouter();
  const nav = useNav();
  const [drawer, setDrawer] = useState(false);

  // Keyboard shortcuts: Ctrl (or Cmd on a Mac) + a letter. Add more letters to this map.
  const canSeeOrders = can("bill:reports");
  useEffect(() => {
    const shortcuts: Record<string, string | undefined> = {
      o: canSeeOrders ? `${base}/bills` : undefined,
      s: base,
    };
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (!(key in shortcuts)) return;
      // Also stops the browser's own "Open file" and "Save page" dialogs.
      e.preventDefault();
      const href = shortcuts[key];
      if (href) router.push(href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [base, canSeeOrders, router]);
  const title = nav.find((n) => isActive(n, pathname))?.label ?? "Billing";
  const captainOrder = mode === "captain" && (pathname === `${base}/order` || pathname.startsWith(`${base}/order/`));

  // Close the drawer with Escape, and whenever the screen changes.
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-2 sm:px-4">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setDrawer(true)}
          aria-label="Open menu"
        >
          <Menu className="size-5" />
        </Button>
        {mode === "captain" ? (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-base font-semibold">{captainOrder ? "Order menu" : title}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {subOutlet.name}
            </p>
          </div>
        ) : (
          <>
            <span className="mr-1 hidden size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground md:flex">
              <ReceiptText className="size-4" />
            </span>
            {session.defaultOrderType && (
              <Button asChild>
                <Link href={base}>New Order</Link>
              </Button>
            )}
            <BillSearch />
          </>
        )}
        <nav className="ml-auto flex items-center">
          {mode === "pos" &&
            nav
              .filter((n) => !n.drawerOnly && n.href !== base && !n.href.endsWith("/operations"))
              .map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={isActive(n, pathname) ? "page" : undefined}
                  className={cn(
                    "hidden min-w-16 flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors lg:flex",
                    isActive(n, pathname)
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <n.icon className="size-5" />
                  {n.label}
                </Link>
              ))}
        </nav>
      </header>

      <Drawer
        open={drawer}
        onClose={() => setDrawer(false)}
        nav={nav}
        pathname={pathname}
      />
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  );
}

/** Counter shortcut: type a bill number and press Enter to open that bill. */
function BillSearch() {
  const { outletSlug, base } = useBilling();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  return (
    <Form
      className="relative"
      onSubmit={() => {
        const no = Number(value);
        if (!no) return;
        start(async () => {
          const id = await findOrderAction(outletSlug, no);
          if (!id) return notify(`No bill #${no} found.`);
          setValue("");
          router.push(`${base}/order/${id}`);
        });
      }}
    >
      {pending ? (
        <Loader2 className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : (
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      )}
      <FormInput
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
        inputMode="numeric"
        placeholder="Bill no"
        aria-label="Find a bill by number"
        className="h-8 w-24 rounded-lg border bg-background pl-8 pr-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 sm:w-28"
      />
    </Form>
  );
}

const drawerItem = (active: boolean) =>
  cn(
    "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition-colors",
    active ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted",
  );

function Drawer({
  open,
  onClose,
  nav,
  pathname,
}: {
  open: boolean;
  onClose: () => void;
  nav: NavItem[];
  pathname: string;
}) {
  const session = useBilling();
  const {
    outletSlug,
    base,
    subOutlet,
    locations,
    userName,
    roleLabel,
    mode,
  } = session;
  const [pending, start] = useTransition();
  return (
    <div
      className={cn("fixed inset-0 z-50", !open && "pointer-events-none")}
      aria-hidden={!open}
    >
      <div
        onClick={onClose}
        className={cn(
          "absolute inset-0 bg-black/40 transition-opacity duration-200",
          open ? "opacity-100" : "opacity-0",
        )}
      />
      <aside
        inert={!open}
        aria-label="Menu"
        className={cn(
          "absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col border-r bg-background transition-transform duration-300 ease-out",
          open ? "translate-x-0 shadow-2xl" : "-translate-x-full",
        )}
      >
        <div className="flex items-start gap-3 border-b px-4 py-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ReceiptText className="size-5" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            {locations.length > 1 ? (
              <FormSelect
                triggerAppearance="location"
                value={subOutlet.id}
                disabled={pending}
                onChange={(e) =>
                  start(async () => {
                    try {
                      const result = await switchSubOutletAction(outletSlug, e.target.value);
                      if (!result.ok) return notify(result.message, "error");
                      onClose();
                      window.location.replace(base);
                    } catch (error) {
                      notify(error instanceof Error ? error.message : "Could not switch locations.", "error");
                    }
                  })
                }
                className="w-full min-w-0 cursor-pointer truncate bg-transparent font-semibold outline-none"
              >
                {locations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </FormSelect>
            ) : (
              <p className="truncate font-semibold">{subOutlet.name}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {mode === "captain" ? "Captain" : "Billing"} · {roleLabel}
              {pending && " · switching…"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close menu"
            className="text-muted-foreground"
          >
            <X className="size-5" />
          </Button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {mode === "captain" && session.defaultOrderType && (
            <Link
              href={base}
              onClick={onClose}
              className={drawerItem(false)}
            >
              <ClipboardList className="size-5" />
              New KOT
            </Link>
          )}
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={onClose}
              aria-current={isActive(n, pathname) ? "page" : undefined}
              className={drawerItem(isActive(n, pathname))}
            >
              <n.icon className="size-5" />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-3 border-t p-4">
          <p className="text-sm">
            <span className="text-muted-foreground">Signed in as </span>
            <span className="font-medium">{userName}</span>
          </p>
          <SignOutButton className="w-full" />
        </div>
      </aside>
    </div>
  );
}
