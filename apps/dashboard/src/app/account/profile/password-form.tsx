"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { notify } from "@ui/toast";
import { authClient } from "@outlett/auth/client";

/** Staff change their 6-digit PIN; owners and admins change their password. */
export function PasswordForm({ pin = false }: { pin?: boolean }) {
  const noun = pin ? "PIN" : "password";
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setMessage({ ok: false, text: `New ${noun}s do not match.` });
      return;
    }
    if (pin && !/^\d{6}$/.test(newPassword)) {
      setMessage({ ok: false, text: "PIN must be exactly 6 digits." });
      return;
    }
    if (!pin && (newPassword.length < 10 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword))) {
      setMessage({ ok: false, text: "Password must be at least 10 characters with a letter and a number." });
      return;
    }
    setPending(true);
    setMessage(null);
    const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
    if (result.error) {
      setMessage({ ok: false, text: result.error.message || `Unable to change the ${noun}.` });
      setPending(false);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage(null);
    notify(`${pin ? "PIN" : "Password"} changed successfully.`);
    setPending(false);
  }

  return <form onSubmit={submit} className="space-y-4"><label className="block text-sm font-medium">Current {noun}<Input className="mt-2" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" required /></label><label className="block text-sm font-medium">New {noun}<Input className={`mt-2 ${pin ? "font-mono tracking-widest" : ""}`} type="password" value={newPassword} onChange={(event) => setNewPassword(pin ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)} autoComplete="new-password" inputMode={pin ? "numeric" : undefined} required /><span className="mt-1 block text-xs font-normal text-muted-foreground">{pin ? "Exactly 6 digits." : "At least 10 characters, with a letter and a number."}</span></label><label className="block text-sm font-medium">Confirm new {noun}<Input className={`mt-2 ${pin ? "font-mono tracking-widest" : ""}`} type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(pin ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)} autoComplete="new-password" inputMode={pin ? "numeric" : undefined} required /></label>{message && <p className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${message.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>{message.ok && <CheckCircle2 className="size-4" />}{message.text}</p>}<Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Change {noun}</Button></form>;
}
