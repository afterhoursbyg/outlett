"use client";

import { todayIST } from "@core/lib/format";
import { Input } from "@ui/input";
import { cn } from "@ui/utils";

/** Title bar shared by the list screens, with room for a date picker or actions on the right. */
export function ScreenHeader({ title, hint, children }: { title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-background px-3 py-3 sm:px-5">
      <div className="mr-auto min-w-0">
        <h1 className="text-lg font-semibold">{title}</h1>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function DatePick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Input type="date" aria-label="Business date" className="w-40" value={value || todayIST()} max={todayIST()} onChange={(e) => onChange(e.target.value === todayIST() ? "" : e.target.value)} />;
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: "primary" }) {
  return (
    <div className={cn("rounded-xl border bg-card px-4 py-3", tone === "primary" && "border-primary/30 bg-primary/5")}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div role="tablist" className="no-scrollbar flex gap-1 overflow-x-auto overflow-y-hidden border-b bg-background px-3 sm:px-5">
      {options.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={cn("shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors", value === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>)}
    </div>
  );
}

export const th = "px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground";
export const td = "px-3 py-2.5 text-sm";
