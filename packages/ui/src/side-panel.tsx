"use client";

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { Button } from "@ui/button";
import { Tooltip } from "@ui/tooltip";
import { cn } from "@ui/utils";

/** A panel that slides in from the right, over a dimmed page. */
export function SidePanel({ open, onClose, title, subtitle, children, panelClassName }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode; panelClassName?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <div className={cn("fixed inset-0 z-50", !open && "pointer-events-none")} aria-hidden={!open}>
      <div onClick={onClose} className={cn("absolute inset-0 bg-black/40 transition-opacity duration-200", open ? "opacity-100" : "opacity-0")} />
      <aside role="dialog" aria-label={title} inert={!open} className={cn("absolute inset-y-0 right-0 flex w-full flex-col border-l bg-background transition-transform duration-300 ease-out sm:w-[30rem]", open ? "translate-x-0 shadow-2xl" : "translate-x-full", panelClassName)}>
        <header className="flex items-start justify-between gap-3 border-b px-5 py-4 text-left">
          <div><h2 className="text-lg font-semibold">{title}</h2>{subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}</div>
          <Tooltip content="Close"><Button size="icon" variant="ghost" onClick={onClose}><X /><span className="sr-only">Close</span></Button></Tooltip>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4 text-left">{open && children}</div>
      </aside>
    </div>
  );
}
