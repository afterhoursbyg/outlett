"use client";

import { CheckCircle2, X, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@ui/utils";

type Toast = { id: number; tone: "success" | "error"; message: string };
type Listener = (toast: Toast) => void;

const listeners = new Set<Listener>();
let nextId = 1;

/**
 * Shows a short message in the corner, e.g. "Unit saved." after a save.
 * Callable from any client component; the <Toaster /> in the root layout shows it.
 */
export function notify(message: string, tone: Toast["tone"] = "success") {
  if (!message) return;
  const toast = { id: nextId++, tone, message };
  listeners.forEach((l) => l(toast));
}

/** Long messages (e.g. an Outlet ID and sign-in details) stay up longer. */
const lifetime = (message: string) => Math.min(12000, 4000 + message.length * 40);

function ToastItem({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(lifetime(toast.message));
  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(onDone, remaining.current);
    return () => { clearTimeout(timer); remaining.current -= Date.now() - started; };
  }, [paused, onDone]);
  const Icon = toast.tone === "success" ? CheckCircle2 : XCircle;
  return (
    <li
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={cn(
        // Phones: compact, sized to the message. Larger screens: the full-width card.
        "pointer-events-auto flex max-w-full items-start gap-2 rounded-lg border bg-background px-3 py-2 text-xs shadow-lg sm:w-full sm:gap-2.5 sm:px-3.5 sm:py-3 sm:text-sm",
        toast.tone === "success" ? "border-emerald-200 dark:border-emerald-400/40" : "border-red-200 dark:border-red-400/40",
      )}
    >
      <Icon className={cn("mt-px size-3.5 shrink-0 sm:mt-0.5 sm:size-4", toast.tone === "success" ? "text-emerald-600 dark:text-emerald-300" : "text-red-600 dark:text-red-300")} />
      <p className="min-w-0 flex-1">{toast.message}</p>
      <button type="button" onClick={onDone} aria-label="Dismiss" className="-m-1 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
        <X className="size-3 sm:size-3.5" />
      </button>
    </li>
  );
}

/** Mount once (root layout). Newest message at the bottom; hovering keeps a message up. */
export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const add: Listener = (t) => setToasts((list) => [...list.slice(-3), t]);
    listeners.add(add);
    return () => { listeners.delete(add); };
  }, []);
  return (
    <ol aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-3 z-[100] flex flex-col items-end gap-1.5 sm:inset-x-4 sm:bottom-4 sm:left-auto sm:w-96 sm:gap-2">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDone={() => setToasts((list) => list.filter((x) => x.id !== t.id))} />
      ))}
    </ol>
  );
}
