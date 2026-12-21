"use client";

import { Form } from "@ui/form";
import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@ui/button";
import { PasswordInput } from "@ui/password-input";
import { notify } from "@ui/toast";
import { authClient } from "@outlett/auth/client";
import { PASSWORD_HINT, PASSWORD_PATTERN } from "@outlett/validators/accounts";

/** Staff change their 6-digit PIN; owners and admins change their password. */
export function PasswordForm({ pin = false }: { pin?: boolean }) {
  const noun = pin ? "PIN" : "password";
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function submit() {
    setPending(true);
    setMessage("");
    const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
    if (result.error) {
      setMessage(result.error.message || `Unable to change the ${noun}.`);
      setPending(false);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage("");
    notify(`${pin ? "PIN" : "Password"} changed successfully.`);
    setPending(false);
  }

  const inputMode = pin ? "numeric" : undefined;
  const newCredentialClass = pin ? "mt-2 font-mono tracking-widest" : "mt-2";
  const credentialValue = (value: string) => pin ? value.replace(/\D/g, "").slice(0, 6) : value;

  return (
    <Form
      onSubmit={submit}
      validate={(data) => ({
        confirmPassword: data.get("newPassword") === data.get("confirmPassword") ? undefined : `New ${noun}s do not match.`,
      })}
      className="space-y-4"
    >
      <div>
        <PasswordInput label={`Current ${noun}`} className="mt-2" value={currentPassword}
          onChange={(event) => setCurrentPassword(credentialValue(event.target.value))}
          inputMode={inputMode} autoComplete="current-password" required />
      </div>
      <div>
        <PasswordInput label={`New ${noun}`} className={newCredentialClass} name="newPassword" value={newPassword}
          onChange={(event) => setNewPassword(credentialValue(event.target.value))}
          pattern={pin ? "[0-9]{6}" : PASSWORD_PATTERN}
          data-pattern-error={pin ? "Enter a six-digit PIN." : PASSWORD_HINT}
          inputMode={inputMode} autoComplete="new-password" required />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          {pin ? "Exactly 6 digits." : "At least 10 characters, with a letter and a number."}
        </span>
      </div>
      <div>
        <PasswordInput label={`Confirm new ${noun}`} className={newCredentialClass} name="confirmPassword" value={confirmPassword}
          onChange={(event) => setConfirmPassword(credentialValue(event.target.value))}
          inputMode={inputMode} autoComplete="new-password" required />
      </div>
      {message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{message}</p>}
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Change {noun}</Button>
    </Form>
  );
}
