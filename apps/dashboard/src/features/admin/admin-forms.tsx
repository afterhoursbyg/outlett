"use client";

import { FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { CheckCircle2, Loader2, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { Input } from "@ui/input";
import { PasswordInput } from "@ui/password-input";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";
import { PASSWORD_HINT, PASSWORD_PATTERN } from "@outlett/validators/accounts";

import { initialAdminState, type AdminActionState } from "./action-state";
import { createOutletWithOwner } from "./api";

const labelClass = "block text-sm font-medium";
const selectClass = "mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

/** Errors only: a successful save shows its message as a toast. */
function Result({ state }: { state: AdminActionState }) {
  if (!state.message || state.ok) return null;
  return (
    <p role="status" className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-sm", state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700")}>
      {state.ok && <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}{state.message}
    </p>
  );
}

function OwnerModeSelector({ value, onChange }: {
  value: "new" | "existing";
  onChange: (value: "new" | "existing") => void;
}) {
  return (
    <label className={labelClass}>
      Account
      <FormSelect name="ownerMode" className={selectClass} value={value} onChange={(event) => onChange(event.target.value === "existing" ? "existing" : "new")}>
        <option value="new">New user</option>
        <option value="existing">Existing user</option>
      </FormSelect>
    </label>
  );
}

export function CreateOutletForm() {
  const { state, pending, onSubmit, formKey } = useFormAction(createOutletWithOwner, initialAdminState);
  const [ownerMode, setOwnerMode] = useState<"new" | "existing">("new");
  const [lastOk, setLastOk] = useState(0);
  if (state.ok && state.at !== lastOk) {
    setLastOk(state.at);
    setOwnerMode("new");
  }
  const needsDetails = ownerMode === "new";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Plus className="size-5 text-primary" />Create outlet and owner</CardTitle>
        <CardDescription>Create a new owner account or assign an existing owner.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form key={formKey} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <label className={cn(labelClass, "sm:col-span-2")}>
            Outlet name
            <Input className="mt-1.5" name="name" minLength={2} maxLength={160} placeholder="Indiranagar Kitchen" required />
          </label>
          <p className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground sm:col-span-2">A random six-digit Outlet ID is assigned automatically and shown once the outlet is created. Staff type it on the first sign-in screen.</p>
          <label className={cn(labelClass, "sm:col-span-2")}>
            First sub-outlet name
            <Input className="mt-1.5" name="subOutletName" placeholder="Maya Food Court" minLength={2} maxLength={120} required />
          </label>
          <fieldset className="min-w-0 rounded-lg border p-4 sm:col-span-2">
            <legend className="px-2 text-sm font-semibold">Owner account</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <OwnerModeSelector value={ownerMode} onChange={setOwnerMode} />
              <label className={labelClass}>
                Owner email
                <Input className="mt-1.5" name="ownerEmail" type="email" autoComplete="section-owner email" required />
              </label>
              {needsDetails && <>
                <label className={labelClass}>
                  Name
                  <Input className="mt-1.5" name="ownerName" autoComplete="section-owner name" minLength={2} maxLength={160} required />
                </label>
                <label className={labelClass}>
                  Username
                  <Input className="mt-1.5" name="ownerUsername" autoComplete="section-owner username" minLength={3} maxLength={40} pattern="[A-Za-z0-9_.]{3,40}" data-pattern-error="Use 3–40 letters, numbers, dots or underscores." required />
                </label>
                <div>
                  <PasswordInput label="Temporary password" className="mt-1.5" name="ownerPassword" autoComplete="section-owner new-password" minLength={10} maxLength={128} pattern={PASSWORD_PATTERN} data-pattern-error={PASSWORD_HINT} required />
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">{PASSWORD_HINT}</span>
                </div>
              </>}
            </div>
          </fieldset>
          <div className="sm:col-span-2"><Result state={state} /></div>
          <Button type="submit" className="sm:col-span-2" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Create outlet and owner</Button>
        </Form>
      </CardContent>
    </Card>
  );
}

