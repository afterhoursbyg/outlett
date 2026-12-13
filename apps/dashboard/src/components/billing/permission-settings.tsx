"use client";

import { Loader2, Settings, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";

import { saveBillingPermissionsAction, setBillingRoleAction } from "@/app/outlet/[outletSlug]/biller-app/actions";
import { SidePanel } from "@/components/shared/side-panel";
import { BILLING_PERMISSIONS, type BillingRole } from "@outlett/auth/billing-permissions";
import { Button } from "@ui/button";
import { IconAction } from "@ui/icon-action";
import { notify } from "@ui/toast";
import { cn } from "@ui/utils";

function PermissionChecklist({ checked, onChange, disabled, readOnly = false }: {
  checked: string[];
  onChange: (checked: string[]) => void;
  disabled: boolean;
  readOnly?: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{checked.length} of {BILLING_PERMISSIONS.length} permissions</span>
        {!readOnly && (
          <div className="flex gap-3">
            <button type="button" className="font-medium text-primary hover:underline" disabled={disabled} onClick={() => onChange(BILLING_PERMISSIONS.map(({ key }) => key))}>Allow all</button>
            <button type="button" className="font-medium text-primary hover:underline" disabled={disabled} onClick={() => onChange([])}>Clear all</button>
          </div>
        )}
      </div>
      <ul className="divide-y rounded-lg border">
        {BILLING_PERMISSIONS.map(({ key, label, description }) => (
          <li key={key}>
            <label className={cn("flex items-start gap-3 px-4 py-3", !readOnly && "cursor-pointer hover:bg-muted/50")}>
              <input
                type="checkbox"
                checked={checked.includes(key)}
                disabled={disabled || readOnly}
                onChange={(event) => onChange(event.target.checked ? [...checked, key] : checked.filter((permission) => permission !== key))}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{description}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

type RoleProps = { outletSlug: string; role: BillingRole; roleLabel: string };
type StaffOption = { id: string; name: string; username: string | null; subOutletName: string };

export function AddBillingStaff({ outletSlug, role, roleLabel, staff }: RoleProps & { staff: StaffOption[] }) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <>
      <Button size="sm" type="button" onClick={() => { setUserId(""); setChecked([]); setError(""); setOpen(true); }}>
        <UserPlus /> Add {roleLabel}
      </Button>
      <SidePanel open={open} onClose={() => { if (!pending) setOpen(false); }} title={`Add ${roleLabel}`}>
        {staff.length === 0 ? (
          <p className="text-sm text-muted-foreground">There are no eligible Staff accounts. Add a Staff member in Team and assign them to an active sub-outlet first.</p>
        ) : (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            if (!userId || !checked.length || pending) return;
            setError("");
            start(async () => {
              try {
                const result = await setBillingRoleAction(outletSlug, userId, role, checked);
                if (!result.ok) return setError(result.message);
                notify(result.message);
                setOpen(false);
              } catch (error) {
                setError(error instanceof Error ? error.message : "Could not add this person.");
              }
            });
          }}>
            <label className="block text-sm font-medium">
              Staff member
              <select
                className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                value={userId}
                disabled={pending}
                onChange={(event) => { setUserId(event.target.value); setChecked([]); setError(""); }}
                required
              >
                <option value="" disabled>Choose a staff member</option>
                {staff.map((person) => (
                  <option key={person.id} value={person.id}>{person.name}{person.username ? ` (@${person.username})` : ""} · {person.subOutletName}</option>
                ))}
              </select>
            </label>
            <p className="text-sm text-muted-foreground">Choose at least one permission to grant app access.</p>
            <PermissionChecklist checked={checked} onChange={setChecked} disabled={pending || !userId} />
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button disabled={pending || !userId || checked.length === 0}>{pending && <Loader2 className="animate-spin" />}Add with permissions</Button>
            </div>
          </form>
        )}
      </SidePanel>
    </>
  );
}

export function PermissionSettings({ outletSlug, role, roleLabel, person, canEdit }: RoleProps & {
  person: { id: string; name: string; permissions: string[] };
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(person.permissions);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const changed = checked.length !== person.permissions.length || checked.some((key) => !person.permissions.includes(key));

  function save(remove: boolean) {
    setError("");
    start(async () => {
      try {
        const result = remove
          ? await setBillingRoleAction(outletSlug, person.id, role, null)
          : await saveBillingPermissionsAction(outletSlug, person.id, role, checked);
        if (!result.ok) return setError(result.message);
        notify(result.message);
        setOpen(false);
      } catch (error) {
        setError(error instanceof Error ? error.message : "Could not update this person.");
      }
    });
  }

  return (
    <>
      <IconAction label={canEdit ? "Manage app access" : "View app permissions"} icon={Settings}
        onClick={() => { setChecked(person.permissions); setError(""); setOpen(true); }} />
      <SidePanel open={open} onClose={() => { if (!pending) setOpen(false); }} title={person.name} subtitle={roleLabel}>
        <div className="space-y-4">
          <PermissionChecklist checked={checked} onChange={setChecked} disabled={pending} readOnly={!canEdit} />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {canEdit ? (
            <>
              <p className="text-sm text-muted-foreground">Clearing all permissions pauses app access. Moving this person to Staff also removes them from this list.</p>
              <div className="flex flex-wrap justify-between gap-2">
                <Button type="button" variant="outline" disabled={pending} onClick={() => save(true)}>Move to Staff</Button>
                <Button type="button" disabled={pending || !changed} onClick={() => save(false)}>{pending && <Loader2 className="animate-spin" />}Save permissions</Button>
              </div>
            </>
          ) : <p className="text-sm text-muted-foreground">Only an owner can change app permissions.</p>}
        </div>
      </SidePanel>
    </>
  );
}
