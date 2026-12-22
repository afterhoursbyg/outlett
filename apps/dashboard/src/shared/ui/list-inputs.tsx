"use client";

import { FormSelect } from "@ui/form-field";
import { ArrowUpDown, ChevronDown, ListFilter, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "@outlett/api-client/router";
import { useEffect, useRef, useState, useTransition } from "react";

import { Input } from "@ui/input";
import { PAGE_SIZES } from "@core/lib/list-params";
import { cn } from "@ui/utils";

/** Rewrites one or more query keys, drops empty ones and resets to page 1. */
function useQueryUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    next.delete("page");
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { update, pending, params };
}

/** Search that updates the URL as you type (debounced), so results stay shareable and server-rendered. */
export function SearchBox({ defaultValue, placeholder }: { defaultValue: string; placeholder: string }) {
  const { update, pending, params } = useQueryUpdater();
  const [value, setValue] = useState(defaultValue);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const urlQ = params.get("q") ?? "";
  // Keep the box in step with back/forward navigation and "clear filters" links (but not with our own typing).
  const [seenQ, setSeenQ] = useState(urlQ);
  if (urlQ !== seenQ) {
    setSeenQ(urlQ);
    if (urlQ !== value.trim()) setValue(urlQ);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (v: string) => {
    setValue(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => update({ q: v.trim() }), 300);
  };
  return (
    <div role="search" className="relative w-full lg:max-w-xs">
      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={value} onChange={(e) => change(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { clearTimeout(timer.current); update({ q: value.trim() }); } }} className="px-9" placeholder={placeholder} aria-label={placeholder} maxLength={100} />
      {value && (
        <button type="button" onClick={() => { setValue(""); clearTimeout(timer.current); update({ q: "" }); }} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
          <X className="size-4" />
        </button>
      )}
      {pending && <span className="sr-only" role="status">Updating results</span>}
    </div>
  );
}

export function PageSizeSelect({ value, defaultSize = 25 }: { value: number; defaultSize?: number }) {
  const { update } = useQueryUpdater();
  return (
    <label className="flex items-center gap-2 text-muted-foreground">
      Rows
      <FormSelect value={value} onChange={(e) => update({ size: Number(e.target.value) === defaultSize ? "" : e.target.value })} className="h-8 rounded-md border bg-background px-2 text-sm text-foreground">
        {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
      </FormSelect>
    </label>
  );
}

/**
 * Toolbar button that opens a small panel of options (filters or sort order).
 * Closes on outside click, Escape, or once an option in it is chosen.
 */
export function ToolbarMenu({ label, icon, badge, active = false, align = "left", children }: {
  label: React.ReactNode;
  icon: "filter" | "sort";
  /** Small count on the button, e.g. how many filters are on. */
  badge?: number;
  /** Highlight the button, e.g. when the list is not in its default order. */
  active?: boolean;
  align?: "left" | "right";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const Icon = icon === "filter" ? ListFilter : ArrowUpDown;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium shadow-xs transition-colors",
          active || badge ? "border-primary/40 bg-secondary text-secondary-foreground" : "bg-background hover:bg-muted",
        )}
      >
        <Icon className="size-4" />
        {label}
        {!!badge && <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-4 text-primary-foreground">{badge}</span>}
        <ChevronDown className={cn("size-3.5 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div
          // Choosing an option (a link) applies it and closes the panel.
          onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}
          className={cn("absolute top-full z-40 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg", align === "right" ? "right-0" : "left-0")}
        >
          {children}
        </div>
      )}
    </div>
  );
}
