"use client";

import { FormTextarea } from "@ui/form-field";
import { Form } from "@ui/form";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";

import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { cn } from "@ui/utils";

const CONFIRM_WORD = "confirm";

export type ConfirmOptions = {
  title: string;
  description?: React.ReactNode;
  /** Label of the final button, e.g. "Delete item". */
  actionLabel?: string;
  /** Red styling for destructive actions (delete, reject, deactivate). */
  destructive?: boolean;
  /** Ask for a reason as well; the action cannot run until one is given. */
  reason?: { label: string; placeholder?: string; minLength?: number };
};

export type ConfirmResult = { reason?: string } | null;

type Pending = ConfirmOptions & { resolve: (result: ConfirmResult) => void };

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<ConfirmResult>) | null>(null);

/**
 * Asks the user to type "confirm" (and optionally a reason) before an
 * important action runs. Resolves to null when cancelled.
 */
export function useConfirm() {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error("useConfirm must be used inside <ConfirmProvider>.");
  return ask;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = useCallback((options: ConfirmOptions) => new Promise<ConfirmResult>((resolve) => setPending({ ...options, resolve })), []);
  const close = (result: ConfirmResult) => {
    pending?.resolve(result);
    setPending(null);
  };
  return (
    <ConfirmContext value={ask}>
      {children}
      {pending && <ConfirmDialog key={pending.title} options={pending} onClose={close} />}
    </ConfirmContext>
  );
}

function ConfirmDialog({ options, onClose }: { options: ConfirmOptions; onClose: (result: ConfirmResult) => void }) {
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const descId = useId();
  const minReason = options.reason?.minLength ?? 3;
  const reasonOk = !options.reason || reason.trim().length >= minReason;
  const ready = typed.trim().toLowerCase() === CONFIRM_WORD && reasonOk;

  useEffect(() => {
    (options.reason ? reasonRef.current : inputRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(null); };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose, options.reason]);

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Cancel" className="absolute inset-0 cursor-default bg-foreground/30 backdrop-blur-sm" onClick={() => onClose(null)} />
      <Form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onSubmit={() => { if (ready) onClose({ reason: options.reason ? reason.trim() : undefined }); }}
        className="relative w-full max-w-md rounded-2xl border bg-card p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", options.destructive ? "bg-red-50 text-red-600" : "bg-secondary text-primary")}>
            {options.destructive ? <AlertTriangle className="size-5" /> : <ShieldCheck className="size-5" />}
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold leading-tight">{options.title}</h2>
            {options.description && <div id={descId} className="mt-1.5 text-sm leading-6 text-muted-foreground">{options.description}</div>}
          </div>
        </div>

        {options.reason && (
          <label className="mt-5 block text-sm font-medium">
            {options.reason.label}
            <FormTextarea
              ref={reasonRef}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={options.reason.placeholder}
              rows={3}
              className="mt-1.5 w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            />
          </label>
        )}

        <label className="mt-5 block text-sm">
          Type <span className="rounded bg-muted px-1.5 py-0.5 font-mono font-semibold">{CONFIRM_WORD}</span> to continue
          <Input ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-1.5 font-mono" autoComplete="off" spellCheck={false} aria-label={`Type ${CONFIRM_WORD} to continue`} />
        </label>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => onClose(null)}>Cancel</Button>
          <Button type="submit" variant={options.destructive ? "destructive" : "default"} disabled={!ready}>{options.actionLabel ?? "Confirm"}</Button>
        </div>
      </Form>
    </div>
  );
}
