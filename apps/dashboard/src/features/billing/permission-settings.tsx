"use client";

import { RecordLogsButton } from "@/shared/ui/record-logs";
import { FormInput, FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { Eye, Loader2, Trash2, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";

import { saveBillingPermissionsAction, setBillingRoleAction } from "@/features/billing/api";
import { SidePanel } from "@/shared/ui/side-panel";
import { BILLING_PERMISSIONS, type BillingRole } from "@outlett/auth/billing-permissions";
import { roleLabel as dashboardRoleLabel } from "@outlett/auth/permissions";
import { PasswordInput } from "@ui/password-input";
import { Button } from "@ui/button";
import { useConfirm } from "@ui/confirm-dialog";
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
              <FormInput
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
type StaffOption = { id: string; name: string; username: string | null; role: string; subOutletId: string | null };

export function AddBillingStaff({ outletSlug, role, roleLabel, staff, locations }: RoleProps & { staff: StaffOption[]; locations: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [pin, setPin] = useState("");
  const ownerSelected = staff.some((member) => member.id === userId && member.role === "OWNER");
  const [subOutletId, setSubOutletId] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <>
      <Button size="sm" type="button" onClick={() => { setUserId(""); setPin(""); setSubOutletId(""); setChecked([]); setError(""); setOpen(true); }}>
        <UserPlus /> Add {roleLabel}
      </Button>
      <SidePanel open={open} onClose={() => { if (!pending) setOpen(false); }} title={`Add ${roleLabel}`}>
        {staff.length === 0 || locations.length === 0 ? (
          <p className="text-sm text-muted-foreground">{staff.length === 0 ? "All active members already have access to this app." : "Add an active sub-outlet before assigning app access."}</p>
        ) : (
          <Form className="space-y-4" onSubmit={() => {
            if (!userId || !subOutletId || !checked.length || pending) return;
            setError("");
            start(async () => {
              try {
                const result = await setBillingRoleAction(outletSlug, userId, role, checked, subOutletId, ownerSelected && pin ? pin : undefined);
                if (!result.ok) return setError(result.message);
                notify(result.message);
                setPin("");
                setOpen(false);
              } catch (error) {
                setError(error instanceof Error ? error.message : "Could not add this person.");
              }
            });
          }}>
            <label className="block text-sm font-medium">
              Outlet member
              <FormSelect
                className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                value={userId}
                disabled={pending}
                onChange={(event) => {
                  const id = event.target.value;
                  const assigned = staff.find((member) => member.id === id)?.subOutletId;
                  setUserId(id);
                  setPin("");
                  setSubOutletId(locations.find((location) => location.id === assigned)?.id ?? (locations.length === 1 ? locations[0].id : ""));
                  setChecked([]);
                  setError("");
                }}
                required
              >
                <option value="" disabled>Choose an outlet member</option>
                {staff.map((person) => (
                  <option key={person.id} value={person.id}>{person.name}{person.username ? ` (@${person.username})` : ""} · {dashboardRoleLabel(person.role)}</option>
                ))}
              </FormSelect>
            </label>
            <label className="block text-sm font-medium">
              App location
              <FormSelect className="mt-1.5 w-full rounded-lg border border-input bg-background px-3" value={subOutletId}
                required disabled={pending || !userId} onChange={(event) => setSubOutletId(event.target.value)}>
                <option value="" disabled>Choose a sub-outlet</option>
                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </FormSelect>
            </label>
            {ownerSelected && (
              <PasswordInput label={`New ${roleLabel} PIN (optional)`} name="pin" value={pin}
                onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric" pattern="[0-9]{6}" autoComplete="new-password" disabled={pending} />
            )}
            <p className="text-sm text-muted-foreground">The member keeps their Dashboard role. Choose the permissions they need in this app.</p>
            <PermissionChecklist checked={checked} onChange={setChecked} disabled={pending || !userId} />
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={pending || !userId || !subOutletId || checked.length === 0}>{pending && <Loader2 className="animate-spin" />}Add with permissions</Button>
            </div>
          </Form>
        )}
      </SidePanel>
    </>
  );
}

export function BillingStaffDetails({ outletSlug, role, roleLabel, person, permissions, canEdit }: RoleProps & {
  person: { id: string; name: string; email: string; username: string | null; subOutletName: string | null };
  permissions: string[];
  canEdit: boolean;
}) {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [checked, setChecked] = useState(permissions);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const changed = checked.length !== permissions.length || checked.some((key) => !permissions.includes(key));

  function save(remove: boolean) {
    setError("");
    start(async () => {
      try {
        const result = remove
          ? await setBillingRoleAction(outletSlug, person.id, role, null)
          : await saveBillingPermissionsAction(outletSlug, person.id, role, checked);
        if (!result.ok) {
          if (remove) notify(result.message, "error");
          else setError(result.message);
          return;
        }
        notify(result.message);
        setOpen(false);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not update this person.";
        if (remove) notify(message, "error");
        else setError(message);
      }
    });
  }

  async function removeAccess() {
    const app = role === "BILLER" ? "Billing" : "Captain";
    if (await confirm({
      title: `Remove ${person.name}’s ${app} access?`,
      description: "They’ll keep their Dashboard role and access to any other app.",
      actionLabel: "Remove app access",
      destructive: true,
    })) save(true);
  }

  return (
    <>
      {canEdit && <RecordLogsButton outletSlug={outletSlug} kind="member" id={person.id} name={person.name} />}
      <IconAction label={`View ${person.name}’s app access`} icon={Eye}
        onClick={() => { setEditing(false); setError(""); setOpen(true); }} />
      {canEdit && <IconAction label={`Remove ${person.name}’s app access`} icon={Trash2} tone="danger" disabled={pending} onClick={() => void removeAccess()} />}
      <SidePanel open={open} onClose={() => { if (!pending) setOpen(false); }} title={person.name} subtitle={roleLabel}>
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 rounded-lg border p-4 text-sm text-left">
            <div><dt className="text-muted-foreground">Name</dt><dd>{person.name}</dd></div>
            <div><dt className="text-muted-foreground">Username</dt><dd>{person.username ?? "—"}</dd></div>
            <div className="col-span-2"><dt className="text-muted-foreground">Email</dt><dd className="break-all">{person.email}</dd></div>
            <div><dt className="text-muted-foreground">App</dt><dd>{role === "BILLER" ? "Billing" : "Captain"}</dd></div>
            <div><dt className="text-muted-foreground">Works in</dt><dd>{person.subOutletName ?? "No sub-outlet"}</dd></div>
          </dl>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Permissions</h3>
            {canEdit && !editing && <Button type="button" size="sm" variant="outline" onClick={() => { setChecked(permissions); setEditing(true); }}>Edit permissions</Button>}
          </div>
          <PermissionChecklist checked={editing ? checked : permissions} onChange={setChecked} disabled={pending} readOnly={!editing} />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {editing && (
            <>
              <p className="text-sm text-muted-foreground">Clearing all permissions pauses app access.</p>
              <div className="flex justify-end">
                <Button type="button" disabled={pending || !changed} onClick={() => save(false)}>{pending && <Loader2 className="animate-spin" />}Save permissions</Button>
              </div>
            </>
          )}
        </div>
      </SidePanel>
    </>
  );
}
