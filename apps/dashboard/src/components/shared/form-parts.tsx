"use client";

import { CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { useCallback, useState, useTransition } from "react";

import type { ActionState } from "@/app/outlet/[outletSlug]/inventory/action-state";
import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { useConfirm } from "@ui/confirm-dialog";
import { IconAction } from "@ui/icon-action";
import { notify } from "@ui/toast";
import { CloseOnSave } from "@ui/use-form-action";
import { cn } from "@ui/utils";

/*
 * Form building blocks used across the app: field styles, the inline error
 * message, the collapsible create panel and the delete button.
 */

export const selectClass =
  "mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-60";
export const labelClass = "block text-sm font-medium";

export function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

/** Inline result of a form. Successes appear as a toast instead, so only errors show here. */
export function Status({ state }: { state: ActionState }) {
  if (!state.message || state.ok) return null;
  return (
    <p
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
        state.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-700",
      )}
    >
      {state.ok && <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
      {state.message}
    </p>
  );
}

/** A collapsible card that holds a create form; collapsed by default. */
export function FormPanel({
  title,
  description,
  buttonLabel,
  children,
  defaultOpen = false,
}: {
  title: string;
  description: string;
  buttonLabel: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const close = useCallback(() => setOpen(false), []);
  if (!open)
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus />
        {buttonLabel}
      </Button>
    );
  return (
    <Card className="w-full border-primary/30 shadow-md">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription className="mt-1">{description}</CardDescription>
        </div>
        <IconAction label="Close" icon={X} onClick={() => setOpen(false)} />
      </CardHeader>
      {/* Any form in here closes the panel once it saves. */}
      <CloseOnSave.Provider value={close}><CardContent>{children}</CardContent></CloseOnSave.Provider>
    </Card>
  );
}

/**
 * Delete button with a confirmation. The server re-checks every rule
 * (items in a category, items on a unit, stock history) and explains a refusal.
 */
export function DeleteButton({
  action,
  confirmTitle,
  confirmText,
  disabledReason,
  label = "Delete",
}: {
  action: () => Promise<ActionState>;
  confirmTitle: string;
  confirmText: React.ReactNode;
  disabledReason?: string;
  label?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const ask = useConfirm();
  return (
    <span className="inline-flex flex-col items-end">
      <IconAction
        label={label}
        icon={Trash2}
        tone="danger"
        pending={pending}
        disabled={!!disabledReason}
        disabledReason={disabledReason}
        onClick={async () => {
          if (
            !(await ask({
              title: confirmTitle,
              description: confirmText,
              actionLabel: label,
              destructive: true,
            }))
          )
            return;
          start(async () => {
            const r = await action();
            setError(r.ok ? "" : r.message);
            if (r.ok) notify(r.message || "Deleted.");
          });
        }}
      />
      {error && (
        <span className="mt-1 max-w-56 text-right text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}
