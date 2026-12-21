"use client";

import { FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { useState } from "react";

import { CredentialField } from "@/shared/ui/credential-field";

import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { Input } from "@ui/input";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

import { initialTeamState } from "./action-state";
import { createStaffUser } from "./api";

const selectClass = "mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function TeamForm({ outletSlug, subOutlets, selectedSubOutletId }: { outletSlug: string; selectedSubOutletId?: string; subOutlets: { id: string; name: string }[] }) {
  const { state, pending, onSubmit, formKey } = useFormAction(createStaffUser.bind(null, outletSlug), initialTeamState);
  const [role, setRole] = useState("STAFF");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><UserPlus className="size-5 text-primary" />Add staff member</CardTitle>
        <CardDescription>Usernames are automatically isolated to this outlet.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form key={formKey} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Full name<Input className="mt-1.5" name="name" required /></label>
          <label className="text-sm font-medium">Username<Input className="mt-1.5" name="username" required /></label>
          <label className="text-sm font-medium">
            Role
            <FormSelect name="role" className={selectClass} value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="STAFF">Staff</option>
              <option value="INVENTORY_MANAGER">Inventory Manager</option>
              <option value="MANAGER">Manager</option>
              <option value="ACCOUNTANT">Accountant</option>
              <option value="OWNER">Owner</option>
            </FormSelect>
          </label>
          {role === "STAFF" ? (
            <label className="text-sm font-medium">
              Sub-outlet
              <FormSelect name="subOutletId" className={selectClass} defaultValue={selectedSubOutletId ?? (subOutlets.length === 1 ? subOutlets[0].id : "")} required>
                <option value="" disabled>Choose sub-outlet</option>
                {subOutlets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </FormSelect>
              <span className="mt-1 block text-xs font-normal text-muted-foreground">Sees only this sub-outlet&apos;s stock quantities, no prices.</span>
            </label>
          ) : (
            <p className="self-end pb-2 text-xs text-muted-foreground">{role === "ACCOUNTANT" ? "Works across the outlet: purchases, vendors and salaries." : "Has access to every sub-outlet."}</p>
          )}
          <CredentialField role={role} className="text-sm font-medium sm:col-span-2" />
          {state.message && !state.ok && (
            <p role="status" className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-sm sm:col-span-2", state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700")}>
              {state.ok && <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}{state.message}
            </p>
          )}
          <Button type="submit" className="sm:col-span-2" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Create staff account</Button>
        </Form>
      </CardContent>
    </Card>
  );
}
