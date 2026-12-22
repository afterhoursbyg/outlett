"use client";

import { FormSelect } from "@ui/form-field";
import { Form } from "@ui/form";
import { KeyRound, Loader2, LockOpen, Pencil, UserMinus } from "lucide-react";
import { Fragment, useState, useTransition } from "react";

import { Td } from "@/shared/ui/page-parts";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { useConfirm } from "@ui/confirm-dialog";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { PasswordInput } from "@ui/password-input";
import { notify } from "@ui/toast";
import { useFormAction } from "@ui/use-form-action";
import { cn } from "@ui/utils";

import { initialTeamState } from "./action-state";
import { removeStaffMember, resetStaffPin, unlockStaffUser, updateStaffMember } from "./api";
import { RecordLogsButton } from "@/shared/ui/record-logs";

const SUB_OUTLET_ROLES = new Set(["BILLER", "WAITER", "STAFF"]);
const selectClass = "mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export type TeamMember = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  role: string;
  roleLabel: string;
  subOutletId: string | null;
  subOutletName: string | null;
  locked: boolean;
};

/**
 * One team member as a table row. Owners get Edit, Reset PIN and (when locked)
 * Unlock; the edit and PIN forms open in a full-width row underneath.
 */
export function TeamRow({ outletSlug, member, canManage, locations, cols, showActions, defaultOpen = false }: { outletSlug: string; member: TeamMember; canManage: boolean; locations: { id: string; name: string }[]; cols: number; showActions: boolean; defaultOpen?: boolean }) {
  const [panel, setPanel] = useState<"edit" | "pin" | null>(defaultOpen && canManage ? "edit" : null);
  const [role, setRole] = useState(member.role);
  const [pending, start] = useTransition();
  const confirm = useConfirm();
  // The latest result of any action on this row.
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const reset = useFormAction(resetStaffPin.bind(null, outletSlug, member.id), initialTeamState);
  const save = useFormAction(updateStaffMember.bind(null, outletSlug, member.id), initialTeamState);
  const [seen, setSeen] = useState(0);
  for (const state of [reset.state, save.state]) {
    if (state.message && state.at > seen) {
      setSeen(state.at);
      // Saved: the toast confirms it and the form closes (a PIN is never shown back). Errors stay in the row.
      setMessage(state.ok ? null : { ok: false, text: state.message });
      if (state.ok) setPanel(null);
    }
  }
  const toggle = (next: "edit" | "pin") => {
    setPanel((p) => (p === next ? null : next));
    setRole(member.role);
    setMessage(null);
  };
  async function removeMember() {
    if (!(await confirm({
      title: `Remove ${member.name} from this outlet?`,
      description: "Their Dashboard, Billing, and Captain access for this outlet will end. Their account and work history will be kept.",
      actionLabel: "Remove member",
      destructive: true,
    }))) return;
    setPanel(null);
    setMessage(null);
    start(async () => {
      try {
        const result = await removeStaffMember(outletSlug, member.id);
        if (result.ok) notify(result.message);
        else setMessage({ ok: false, text: result.message });
      } catch (error) {
        setMessage({ ok: false, text: error instanceof Error ? error.message : "Could not remove this team member." });
      }
    });
  }


  return (
    <Fragment>
      <tr className={cn("group", panel && "[&>td]:border-b-0")}>
        <Td>
          <span className="font-medium">{member.name}</span>
          {member.locked && <Badge variant="destructive" className="ml-2">Locked</Badge>}
        </Td>
        <Td className="font-mono text-xs text-muted-foreground">{member.username ?? "—"}</Td>
        <Td className="text-muted-foreground">{member.email ?? "—"}</Td>
        <Td><Badge variant="secondary">{member.roleLabel}</Badge></Td>
        <Td className="text-muted-foreground">
          {member.subOutletName ?? (SUB_OUTLET_ROLES.has(member.role) ? "Unassigned" : "Outlet-wide")}
        </Td>
        {showActions && (
          <Td className="text-right">
            {canManage && (
              <div className="flex items-center justify-end gap-2">
                {member.locked && (
                  <IconAction label="Unlock account" icon={LockOpen} tone="warning" pending={pending} onClick={() => start(async () => { const r = await unlockStaffUser(outletSlug, member.id); setMessage(r.ok ? null : { ok: false, text: r.message }); if (r.ok) notify(r.message); })} />
                )}
                <IconAction label={panel === "edit" ? "Close editor" : "Edit team member"} icon={Pencil} active={panel === "edit"} aria-expanded={panel === "edit"} onClick={() => toggle("edit")} />
                <IconAction label="Remove team member" icon={UserMinus} tone="danger" pending={pending} onClick={() => void removeMember()} />
                <RecordLogsButton outletSlug={outletSlug} kind="member" id={member.id} name={member.name} />
                <IconAction label={panel === "pin" ? "Close PIN reset" : "Reset PIN"} icon={KeyRound} active={panel === "pin"} aria-expanded={panel === "pin"} onClick={() => toggle("pin")} />
              </div>
            )}
            {message && !panel && <p className={cn("mt-1 text-xs", message.ok ? "text-emerald-700" : "text-red-600")}>{message.text}</p>}
          </Td>
        )}
      </tr>
      {panel && (
        <tr className="bg-muted/30">
          <Td colSpan={cols} className="px-3 py-4">
            {panel === "edit" ? (
              <Form key={save.formKey} onSubmit={save.onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs font-medium">Full name<Input className="mt-1" name="name" defaultValue={member.name} required /></label>
                <label className="text-xs font-medium">Username<Input className="mt-1" name="username" defaultValue={member.username ?? ""} autoComplete="off" minLength={3} maxLength={40} /></label>
                <label className="text-xs font-medium">
                  Role
                  <FormSelect name="role" className={selectClass} value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="STAFF">Staff</option>
                    {member.role === "WAITER" && <option value="WAITER" hidden>Captain</option>}
                    {member.role === "BILLER" && <option value="BILLER" hidden>Biller</option>}
                    <option value="INVENTORY_MANAGER">Inventory Manager</option>
                    <option value="MANAGER">Manager</option>
                    <option value="ACCOUNTANT">Accountant</option>
                  </FormSelect>
                </label>
                {SUB_OUTLET_ROLES.has(role) ? (
                  <label className="text-xs font-medium">
                    Sub-outlet
                    <FormSelect name="subOutletId" className={selectClass} defaultValue={member.subOutletId ?? (locations.length === 1 ? locations[0].id : "")} required>
                      <option value="" disabled>Choose sub-outlet</option>
                      {locations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </FormSelect>
                  </label>
                ) : (
                  <p className="self-end pb-2 text-xs text-muted-foreground">{role === "ACCOUNTANT" ? "Works across the outlet." : "Has access to every sub-outlet."}</p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-4">
                  <p className="text-xs text-muted-foreground">Manage Captain and Billing access in the Billing tab.</p>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setPanel(null)}>Cancel</Button>
                    <Button type="submit" size="sm" disabled={save.pending}>{save.pending && <Loader2 className="animate-spin" />}Save changes</Button>
                  </div>
                </div>
              </Form>
            ) : (
              <Form key={reset.formKey} onSubmit={reset.onSubmit} className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">New PIN for {member.name}</span>
                <PasswordInput name="pin" inputMode="numeric" pattern="[0-9]{6}" onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, "").slice(0, 6); }} placeholder="6-digit PIN" autoComplete="off" aria-label="New PIN" className="w-40 font-mono tracking-widest" required />
                <Button type="submit" size="sm" disabled={reset.pending}>{reset.pending && <Loader2 className="animate-spin" />}Save PIN</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setPanel(null)}>Cancel</Button>
                <span className="text-xs text-muted-foreground">They are signed out everywhere and the account is unlocked.</span>
              </Form>
            )}
            {message && <p className={cn("mt-2 text-xs", message.ok ? "text-emerald-700" : "text-red-600")}>{message.text}</p>}
          </Td>
        </tr>
      )}
    </Fragment>
  );
}
