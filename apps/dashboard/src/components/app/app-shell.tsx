"use client";

import { useOutletEvents } from "@outlett/api-client/realtime";
import { useQueryClient } from "@tanstack/react-query";

import {
  BookOpenText,
  ChevronDown,
  createLucideIcon,
  type LucideIcon,
  Tags,
  ChevronsUpDown,
  Monitor,
  LayoutDashboard,
  Layers,
  Loader2,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  Warehouse,
  X,
  ChartColumn,
} from "lucide-react";
import Link from "@outlett/api-client/router";
import { usePathname } from "@outlett/api-client/router";
import { useCallback, useEffect, useState, useTransition } from "react";

import { selectSubOutletAction } from "@/app/outlet/[outletSlug]/inventory/actions";

import { Button } from "@ui/button";
import { Tooltip } from "@ui/tooltip";
import { ConfirmProvider } from "@ui/confirm-dialog";
import { notify } from "@ui/toast";
import {
  AccountMenu,
  NotificationsPanel,
} from "@/components/app/top-bar";
import { authClient } from "@outlett/auth/client";
import {
  inventoryGroups,
  vendorsItem,
  type NavCounts,
  type NavItem,
} from "@/lib/inventory-nav";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";
import { RefreshButton } from "@/components/app/pwa";
import { cn } from "@ui/utils";
import { canAny, isSubOutletRole, roleLabel, type AppRole } from "@outlett/auth/permissions";

type ShellProps = {
  outletName: string;
  outletCode: string;
  outletSlug: string;
  userName: string;
  role: AppRole;
  isPlatformAdmin: boolean;
  counts: NavCounts;
  outletStore: { id: string; name: string; productStock: boolean };
  subOutlets: { id: string; name: string; productStock: boolean }[];
  subOutletId: string;
  children: React.ReactNode;
};

const dashboardItem: NavItem = {
  label: "Dashboard",
  href: "",
  icon: LayoutDashboard,
  // The badge signals pending requests that can be reviewed in Salaries.
  permissions: ["reports:read", "stock:cost", "salary:approve"],
  badge: "requests",
};


// Each sub-outlet's menu items; their recipes live under Inventory → Item recipes.
// Sits above the Inventory section in the sidebar.
const menuItem: NavItem = { label: "Menu", href: "/menu", icon: BookOpenText, permissions: ["item:write"], requires: "subOutlet" };
const ForkAndSpoon = createLucideIcon("ForkAndSpoon", [
  ["path", { d: "M4 3v5a3 3 0 0 0 6 0V3M7 3v18", key: "fork" }],
  ["ellipse", { cx: "17", cy: "7", rx: "3", ry: "4", key: "spoon-bowl" }],
  ["path", { d: "M17 11v10", key: "spoon-handle" }],
]);
const menuChildren: NavItem[] = [
  { label: "Items", href: "/menu/items", icon: ForkAndSpoon, permissions: ["item:write"], requires: "subOutlet" },
  { label: "Categories", href: "/menu/categories", icon: Tags, permissions: ["item:write"], requires: "subOutlet" },
];

const outletItems: NavItem[] = [
  // Billing reports: the day end summary and the report catalog.
  { label: "Reports", href: "/reports", icon: ChartColumn, permissions: ["reports:read"] },
  // Who bills, what they may do, and which tables they use. The billing app itself is a separate app.
  { label: "Billing", href: "/biller-app", icon: Monitor, permissions: ["staff:manage", "item:write"] },
  vendorsItem,
  {
    label: "Sub-outlets",
    href: "/sub-outlets",
    icon: MapPin,
    permissions: ["suboutlet:manage"],
  },
  {
    label: "Salaries",
    href: "/salaries",
    icon: Wallet,
    permissions: ["salary:manage"],
    badge: "requests",
  },
  { label: "Team", href: "/team", icon: Users, permissions: ["staff:manage"] },
  // Billers, waiters and staff: their own salary, month by month.
  { label: "Salary", href: "/my-salary", icon: Wallet, permissions: ["salary:self"] },
];

const ease =
  "duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none";
const railDividerClass = "relative mb-2 after:pointer-events-none after:absolute after:-bottom-[5px] after:left-1/2 after:h-px after:w-8 after:-translate-x-1/2 after:bg-border";

function StockLocationSwitcher({
  outletSlug,
  outletStore,
  subOutlets,
  subOutletId,
  onChanged,
}: {
  outletSlug: string;
  outletStore: { id: string; name: string };
  subOutlets: { id: string; name: string }[];
  subOutletId: string;
  /** Called once the new location is loaded, e.g. to close the mobile menu. */
  onChanged?: () => void;
}) {
  const [pending, start] = useTransition();
  return (
    <label className="relative flex items-center gap-1.5 text-xs">
      {pending ? (
        <Loader2 className="size-3 animate-spin text-primary" />
      ) : (
        <MapPin className="size-3 text-primary" />
      )}
      <span className="sr-only">Stock location</span>
      <select
        value={subOutletId}
        disabled={pending}
        onChange={(e) =>
          start(async () => {
            try {
              const result = await selectSubOutletAction(outletSlug, e.target.value);
              if (!result.ok) return notify(result.message, "error");
              onChanged?.();
              window.location.reload();
            } catch (error) {
              notify(error instanceof Error ? error.message : "Could not switch locations.", "error");
            }
          })
        }
        className="w-full cursor-pointer appearance-none truncate rounded-md bg-transparent pr-5 font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        <option value={outletStore.id}>{outletStore.name}</option>
        <optgroup label="Sub-outlets">
          {subOutlets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </optgroup>
      </select>
      <ChevronsUpDown className="pointer-events-none absolute right-0 size-3 text-muted-foreground" />
    </label>
  );
}

function NavLink({
  item,
  base,
  pathname,
  counts,
  rail,
  nested,
  exact,
  onNavigate,
}: {
  item: NavItem;
  base: string;
  pathname: string;
  counts: NavCounts;
  rail: boolean;
  nested?: boolean;
  exact?: boolean;
  onNavigate: () => void;
}) {
  const { label, href, icon: Icon, badge } = item;
  const target = `${base}${href}`;
  const active =
    href === "" || exact || item.exact ? pathname === target : pathname.startsWith(target);
  const count = badge ? counts[badge] : 0;
  const link = (
    <Link
      href={target}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
        nested && !rail && "h-8",
        rail && "w-full justify-center",
        rail && nested && "mt-1.5",
        rail && !nested && railDividerClass,
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      <Icon
        className={cn(
          "size-[18px] shrink-0",
          nested && !rail && "size-4",
          active
            ? "text-primary"
            : "text-muted-foreground group-hover:text-foreground",
        )}
      />
      <span
        className={cn(
          "truncate whitespace-nowrap transition-opacity",
          ease,
          rail && "sr-only",
        )}
      >
        {label}
      </span>
      {count > 0 &&
        (rail ? (
          <span
            className={cn(
              "absolute right-1.5 top-1.5 size-2 rounded-full",
              badge === "low" ? "bg-amber-500" : "bg-primary",
            )}
          />
        ) : (
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
              badge === "low"
                ? "bg-amber-100 text-amber-800"
                : "bg-primary text-primary-foreground",
            )}
          >
            {count}
          </span>
        ))}
    </Link>
  );
  // Collapsed to icons only: the label moves into a tooltip.
  return rail ? <Tooltip content={label} side="right">{link}</Tooltip> : link;
}

export function AppShell({
  outletName,
  outletCode,
  outletSlug,
  userName,
  role,
  isPlatformAdmin,
  counts,
  outletStore,
  subOutlets,
  subOutletId,
  initialCollapsed = false,
  children,
}: ShellProps & { initialCollapsed?: boolean }) {
  const pathname = usePathname();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const base = `/outlet/${outletSlug}`;
  const accountant = role === "ACCOUNTANT";
  const accountantDashboard = accountant && pathname === base;
  const invalidate = useCallback(() => { void client.invalidateQueries({ queryKey: ["dashboard"] }); }, [client]);
  useOutletEvents(outletSlug, invalidate);

  // Accountants only act on salary approvals; stock counts are not theirs.
  const alertTotal = role === "ACCOUNTANT" ? counts.requests : counts.incoming + counts.approvals + counts.low;
  const inOutletStore = subOutletId === outletStore.id;
  const location = inOutletStore ? outletStore : subOutlets.find((s) => s.id === subOutletId);
  const subOutletName = location?.name;

  const showProductsTab = !inOutletStore && !!location?.productStock;
  const visible = (items: NavItem[]) =>
    items.filter(
      (item) =>
        canAny(role, item.permissions) &&
        (item.requires !== "productStock" || showProductsTab) &&
        (item.requires !== "subOutlet" || !inOutletStore),
    );
  // Accountants, inventory managers and sub-outlet staff (billers, waiters, staff) have no
  // Inventory section: their pages sit directly in the sidebar as main tabs.
  // Accountants also get their outlet pages there.
  const flatInventory = accountant || role === "INVENTORY_MANAGER" || isSubOutletRole(role);
  const inventory = flatInventory
    ? []
    : inventoryGroups
        .map((g) => ({ ...g, items: visible(g.items) }))
        .filter((g) => g.items.length > 0);
  const accountantNav = flatInventory
    ? [
        ...visible(inventoryGroups.flatMap((g) => g.items)),
        ...(accountant ? visible(outletItems.filter((i) => ["Vendors", "Salaries"].includes(i.label))) : []),
      ]
    : [];
  const outlet = accountant ? [] : visible(outletItems);
  const menu = accountant ? [] : visible([menuItem]);
  const menuKids = visible(menuChildren);
  const menuActive = pathname.startsWith(`${base}/menu`);
  // Vendors keeps its /inventory/vendors address but lives in the outer menu.
  const inventoryActive = pathname.startsWith(`${base}/inventory`) && !pathname.startsWith(`${base}${vendorsItem.href}`);

  // Mobile drawer: close with Escape and stop the page scrolling behind it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  }

  async function signOut() {
    // signOut reports failures in its result instead of throwing; surface them so the button stops spinning.
    const { error } = await authClient.signOut();
    if (error) throw new Error(error.message || "Sign out failed");
    // Full page load, not a client navigation: Next keeps this layout's state (open menu, spinner)
    // and cached pages alive across client navigations, so the next login would inherit them.
    window.location.replace("/sign-in");
  }

  const closeDrawer = () => setOpen(false);
  const renderGroupButton = (rail: boolean, label: string, Icon: LucideIcon, expanded: boolean, active: boolean, onToggle: () => void) => {
    const button = (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={cn(
          "group flex h-9 w-full items-center gap-3 rounded-lg text-sm font-medium transition-colors",
          rail ? "justify-center" : "pl-3 pr-1",
          active && (rail || !expanded) ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
        )}
      >
        <Icon className={cn("size-[18px] shrink-0", active && (rail || !expanded) ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
        <span className={rail ? "sr-only" : "flex-1 whitespace-nowrap text-left"}>{label}</span>
        {!rail && (
          <span className="flex size-7 items-center justify-center rounded-md text-muted-foreground group-hover:text-foreground">
            <ChevronDown className={cn("size-4 transition-transform", ease, !expanded && "-rotate-90")} />
          </span>
        )}
      </button>
    );

    return rail ? <Tooltip content={label} side="right">{button}</Tooltip> : button;
  };

  const renderSidebar = (rail: boolean) => (
    <div className="flex h-full w-full flex-col">
      <div className="relative flex h-16 shrink-0 items-center justify-between gap-2 px-3">
        <Link
          href={base}
          className="flex min-w-0 items-center gap-3"
          title={rail ? "Outlett" : undefined}
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Warehouse className="size-5" />
          </div>
          <div className={cn("whitespace-nowrap", rail && "sr-only")}>
            <p className="font-semibold leading-none tracking-tight">Outlett</p>
          </div>
        </Link>
        <Tooltip content={collapsed ? "Expand sidebar" : "Collapse sidebar"} side="bottom">
          <Button
            variant="ghost"
            size="icon"
            className={cn("hidden shrink-0 lg:inline-flex", rail && "absolute right-0 top-1 size-6 bg-background")}
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            <span className="sr-only">
              {collapsed ? "Expand sidebar" : "Collapse sidebar"}
            </span>
          </Button>
        </Tooltip>
        <Tooltip content="Close menu">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={closeDrawer}
          >
            <X />
            <span className="sr-only">Close menu</span>
          </Button>
        </Tooltip>
      </div>

      <div className="shrink-0 px-3 pb-2">
        <div
          className={cn(
            "flex items-center gap-3 overflow-hidden rounded-xl border bg-background p-2 shadow-xs transition-[border-color,box-shadow,background-color]",
            ease,
            rail && "border-transparent bg-transparent shadow-none",
          )}
          title={rail ? `${outletName} · ${subOutletName}` : undefined}
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
            <Store className="size-4" />
          </div>
          <div
            className={cn(
              "max-h-24 min-w-0 flex-1 transition-[max-height,opacity]",
              ease,
              rail && "pointer-events-none max-h-0 opacity-0",
            )}
          >
            <p className="truncate text-sm font-medium">{outletName}</p>
            <p className="font-mono text-[11px] text-muted-foreground">
              Outlet ID {outletCode}
            </p>
            <div className="mt-1.5 border-t pt-1.5">
              {isSubOutletRole(role) ? (
                // Billers, waiters and staff work in one sub-outlet: show it, nothing to switch.
                <p className="flex items-center gap-1.5 text-xs font-medium">
                  <MapPin className="size-3 text-primary" />
                  <span className="truncate">{subOutlets.find((s) => s.id === subOutletId)?.name}</span>
                </p>
              ) : (
                <StockLocationSwitcher
                  outletSlug={outletSlug}
                  outletStore={outletStore}
                  subOutlets={subOutlets}
                  subOutletId={subOutletId}
                  onChanged={closeDrawer}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <nav className={cn("flex-1 overflow-y-auto overflow-x-hidden px-3 py-3", !rail && "space-y-0.5")}>
        {canAny(role, dashboardItem.permissions) && (
          <NavLink
            item={dashboardItem}
            base={base}
            pathname={pathname}
            counts={counts}
            rail={rail}
            onNavigate={closeDrawer}
          />
        )}

        {menu.length > 0 && (
          <div className={cn(rail && railDividerClass)}>
            {renderGroupButton(rail, menuItem.label, menuItem.icon, menuOpen, menuActive, () => setMenuOpen((previous) => !previous))}
            <div className={cn("grid transition-[grid-template-rows,opacity]", ease, menuOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")} inert={!menuOpen}>
              <div className="overflow-hidden">
                <div className={cn(!rail && "ml-[21px] mt-0.5 space-y-0.5 border-l pl-2")}>
                  {menuKids.map((item) => (
                    <NavLink key={item.label} item={item} base={base} pathname={pathname} counts={counts} rail={rail} nested onNavigate={closeDrawer} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {accountantNav.length > 0 && (
          <div className={cn(!rail && "space-y-0.5")}>
            {accountantNav.map((item) => (
              <NavLink
                key={item.label}
                item={item}
                base={base}
                pathname={pathname}
                counts={counts}
                rail={rail}
                onNavigate={closeDrawer}
              />
            ))}
          </div>
        )}

        {inventory.length > 0 && (
          <div className={cn(rail && railDividerClass)}>
            {renderGroupButton(rail, "Inventory", Layers, inventoryOpen, inventoryActive, () => setInventoryOpen((previous) => !previous))}
            <div
              className={cn(
                "grid transition-[grid-template-rows,opacity]",
                ease,
                inventoryOpen
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0",
              )}
              inert={!inventoryOpen}
            >
              <div className="overflow-hidden">
                <div className={cn(!rail && "ml-[21px] mt-0.5 border-l pl-2")}>
                  {inventory.map((group, i) => (
                    <div key={group.title} className={cn(!rail && i > 0 && "mt-0.5")}>
                      {!rail && group.items.length > 1 && (
                        <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap text-muted-foreground/70">{group.title}</p>
                      )}
                      <div className={cn(!rail && "space-y-0.5")}>
                        {group.items.map((item) => (
                          <NavLink key={item.label} item={item} base={base} pathname={pathname} counts={counts} rail={rail} nested onNavigate={closeDrawer} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {outlet.length > 0 && (
          <div className={cn(!rail && "space-y-0.5")}>
            {outlet.map((item) => (
              <NavLink
                key={item.label}
                item={item}
                base={base}
                pathname={pathname}
                counts={counts}
                rail={rail}
                onNavigate={closeDrawer}
              />
            ))}
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <ConfirmProvider>
      <div className="flex min-h-screen bg-muted/40">
        {/* Desktop: collapses to an icon rail. */}
        <aside
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 overflow-hidden border-r bg-sidebar transition-[width] will-change-[width] lg:block",
            ease,
            collapsed ? "w-[72px]" : "w-64",
          )}
        >
          {renderSidebar(collapsed)}
        </aside>

        {/* Mobile: a drawer that slides in over the page. Always mounted so it can animate out. */}
        <div
          className={cn(
            "fixed inset-0 z-50 lg:hidden",
            !open && "pointer-events-none",
          )}
          inert={!open}
          aria-hidden={!open}
        >
          <button
            className={cn(
              "absolute inset-0 bg-foreground/25 backdrop-blur-sm transition-opacity",
              ease,
              open ? "opacity-100" : "opacity-0",
            )}
            onClick={closeDrawer}
            aria-label="Close navigation"
            tabIndex={-1}
          />
          <aside
            className={cn(
              "absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r bg-sidebar transition-transform will-change-transform",
              ease,
              open ? "translate-x-0 shadow-xl" : "-translate-x-full",
            )}
          >
            {renderSidebar(false)}
          </aside>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur-md sm:px-6">
            <Tooltip content="Open menu" side="bottom">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setOpen(true)}
                aria-expanded={open}
              >
                <Menu />
                <span className="sr-only">Open menu</span>
              </Button>
            </Tooltip>
            <div className="min-w-0 flex-1">
              <p className="hidden text-sm text-muted-foreground lg:block">
                <span className="font-medium text-foreground">
                  {subOutletName}
                </span>
              </p>
            </div>
            {isPlatformAdmin && (
              <Button asChild variant="outline" size="sm">
                <Link href="/admin">
                  <ShieldCheck />
                  Admin view · read only
                </Link>
              </Button>
            )}
            <RefreshButton />
            <NotificationsPanel outletSlug={outletSlug} count={alertTotal} />
            <AccountMenu
              userName={userName}
              profileHref={`/outlet/${outletSlug}/profile`}
              roleLabel={
                roleLabel(role)
              }
              onSignOut={signOut}
            />
          </header>
          <main className="w-full min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
            {accountantDashboard && counts.requests > 0 && (
              <Link href={`${base}/salaries#approvals`} prefetch={false} className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/50 px-4 py-3 text-sm hover:bg-muted">
                <span className="font-medium">{counts.requests} pending salary {counts.requests === 1 ? "request" : "requests"}</span>
                <span className="text-primary">Review in Salaries</span>
              </Link>
            )}
            {children}
          </main>
        </div>
      </div>
    </ConfirmProvider>
  );
}
