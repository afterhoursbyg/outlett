"use client";

import { CheckCircle2, Loader2, Plus, UserPlus } from "lucide-react";
import { useState } from "react";

import { CredentialField } from "@/components/shared/credential-field";
import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { Input } from "@ui/input";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";
import { PASSWORD_HINT, slugify } from "@outlett/validators/accounts";

import { initialAdminState, type AdminActionState } from "./action-state";
import { createOutletUser, createOutletWithOwner } from "./actions";

type OutletOption = { id: string; name: string; outletCode: string };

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

function CreateOutletForm() {
  const { state, pending, onSubmit, formKey } = useFormAction(createOutletWithOwner, initialAdminState);
  const [name, setName] = useState("");
  const [lastOk, setLastOk] = useState(0);
  if (state.ok && state.at !== lastOk) {
    setLastOk(state.at);
    setName("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Plus className="size-5 text-primary" />Create outlet and owner</CardTitle>
        <CardDescription>Creates the outlet, its settings and an owner. If the owner email already has an account, the outlet is added to it.</CardDescription>
      </CardHeader>
      <CardContent>
        <form key={formKey} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <label className={cn(labelClass, "sm:col-span-2")}>
            Outlet name
            <Input className="mt-1.5" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Indiranagar Kitchen" required />
            {name.trim() && <span className="mt-1 block text-xs font-normal text-muted-foreground">Dashboard address: /o/{slugify(name)}</span>}
          </label>
          <p className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground sm:col-span-2">The Outlet ID is assigned automatically (1001, 1002, …) and shown once the outlet is created. Staff type it on the first sign-in screen.</p>
          <label className={cn(labelClass, "sm:col-span-2")}>
            Sub-outlets
            <Input className="mt-1.5" name="subOutlets" placeholder="Maya Food Court, Maya Sweets" />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Main Sub Outlet is created automatically. Enter any additional sub-outlets separated by commas. Purchases are recorded at the outlet level.</span>
          </label>
          <label className={labelClass}>Owner name<Input className="mt-1.5" name="ownerName" required /></label>
          <label className={labelClass}>Owner email<Input className="mt-1.5" name="ownerEmail" type="email" required /></label>
          <label className={cn(labelClass, "sm:col-span-2")}>
            Temporary password
            <Input className="mt-1.5" name="ownerPassword" type="password" autoComplete="new-password" required />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">{PASSWORD_HINT} Ignored if the email already has an account.</span>
          </label>
          <div className="sm:col-span-2"><Result state={state} /></div>
          <Button className="sm:col-span-2" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Create outlet and owner</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function AddUserForm({ outlets }: { outlets: OutletOption[] }) {
  const { state, pending, onSubmit, formKey } = useFormAction(createOutletUser, initialAdminState);
  const [role, setRole] = useState("MANAGER");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><UserPlus className="size-5 text-primary" />Add outlet user</CardTitle>
        <CardDescription>Usernames are scoped to the outlet, so two outlets can each have a &ldquo;biller1&rdquo;.</CardDescription>
      </CardHeader>
      <CardContent>
        <form key={formKey} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <label className={cn(labelClass, "sm:col-span-2")}>
            Outlet
            <select name="outletId" className={selectClass} required>
              {outlets.map((outlet) => <option key={outlet.id} value={outlet.id}>{outlet.name} · {outlet.outletCode}</option>)}
            </select>
          </label>
          <label className={labelClass}>Name<Input className="mt-1.5" name="name" required /></label>
          <label className={labelClass}>Username<Input className="mt-1.5" name="username" required /></label>
          <label className={labelClass}>Email<Input className="mt-1.5" name="email" type="email" required /></label>
          <label className={labelClass}>
            Role
            <select name="role" className={selectClass} value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="OWNER">Owner</option>
              <option value="MANAGER">Manager</option>
              <option value="INVENTORY_MANAGER">Inventory Manager</option>
              <option value="ACCOUNTANT">Accountant</option>
              <option value="STAFF">Staff</option>
            </select>
          </label>
          <CredentialField role={role} className={cn(labelClass, "sm:col-span-2")} />
          <div className="sm:col-span-2"><Result state={state} /></div>
          <Button className="sm:col-span-2" disabled={pending || outlets.length === 0}>{pending && <Loader2 className="animate-spin" />}Create outlet user</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function AdminForms({ outlets }: { outlets: OutletOption[] }) {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <CreateOutletForm />
      <AddUserForm outlets={outlets} />
    </div>
  );
}
