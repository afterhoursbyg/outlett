import Link from "@outlett/api-client/router";
import type { LucideIcon } from "lucide-react";

import { Card, CardContent } from "@ui/card";
import { cn } from "@ui/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PageTabs({ label, tabs, action }: {
  label: string;
  tabs: { href: string; label: React.ReactNode; active: boolean }[];
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b">
      <nav aria-label={label} className="flex flex-wrap gap-1">
        {tabs.map((tab) => (
          <Link key={tab.href} href={tab.href} aria-current={tab.active ? "page" : undefined}
            className={cn("-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors", tab.active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {tab.label}
          </Link>
        ))}
      </nav>
      {action && <div className="pb-1">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = "default" }: { label: string; value: string; hint?: React.ReactNode; icon: LucideIcon; tone?: "default" | "warning" | "danger" | "success" }) {
  const tones = {
    default: "bg-secondary text-primary",
    warning: "bg-amber-50 text-amber-700",
    danger: "bg-red-50 text-red-600",
    success: "bg-emerald-50 text-emerald-700",
  };
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <span className={cn("rounded-lg p-2", tones[tone])}><Icon className="size-4" /></span>
        </div>
        <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
        {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export function EmptyState({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-muted/30 px-6 py-14 text-center">
      <div className="flex size-11 items-center justify-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></div>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-muted-foreground">{description}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

/** The table parts live in the shared UI package so the billing app draws the same tables. */
export { DataTable, tableNoWrap, Td, Th } from "@ui/data-table";

export function ReadOnlyNotice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{children}</p>;
}
