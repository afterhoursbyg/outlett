"use client";

import { PasswordInput } from "@ui/password-input";
import { PASSWORD_HINT, PASSWORD_PATTERN, PIN_HINT } from "@outlett/validators/accounts";

/** Temporary credential for a new account: a 6-digit PIN, or a password for owners. */
export function CredentialField({ role, className, name = "password" }: { role: string; className?: string; name?: string }) {
  const owner = role === "OWNER";
  return (
    <div className={className ?? "text-sm font-medium"}>
      {owner ? (
        <PasswordInput key="password" label="Temporary password" className="mt-1.5" name={name} autoComplete="new-password" pattern={PASSWORD_PATTERN} data-pattern-error={PASSWORD_HINT} required />
      ) : (
        <PasswordInput key="pin" label="Temporary PIN" className="mt-1.5 font-mono tracking-widest" name={name} inputMode="numeric" pattern="[0-9]{6}" data-pattern-error="Enter a six-digit PIN." onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, "").slice(0, 6); }} autoComplete="off" placeholder="6 digits" required />
      )}
      <span className="mt-1 block text-xs font-normal text-muted-foreground">{owner ? PASSWORD_HINT : `${PIN_HINT} Staff sign in with their username and this PIN.`}</span>
    </div>
  );
}
