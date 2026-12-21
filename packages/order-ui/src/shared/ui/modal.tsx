"use client";

import { OrderSkeleton, type OrderLoadingLayout } from "./loading";
import { X } from "lucide-react";

import { Button } from "@ui/button";
import { useEffect } from "react";

/** A small dialog: centred on wide screens, a bottom sheet on phones. Escape or a tap outside closes it. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl bg-background p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close" className="text-muted-foreground"><X className="size-5" /></Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/40 dark:bg-red-400/12 dark:text-red-300">{children}</p>;
}

/** Shown while a screen's first load is on its way, or when it failed. */
export function ScreenState({ loading, error, onRetry, layout, captain, canTake }: { loading: boolean; error: Error | null; onRetry: () => void; layout: OrderLoadingLayout; captain?: boolean; canTake?: boolean }) {
  if (error) return <div className="mx-auto mt-16 max-w-sm px-4 text-center"><ErrorNote>{error.message}</ErrorNote><button type="button" onClick={onRetry} className="mt-3 text-sm font-medium text-primary hover:underline">Try again</button></div>;
  if (loading) return <OrderSkeleton layout={layout} captain={captain} canTake={canTake} />;
  return null;
}
