"use client";

import { Input } from "@ui/input";
import { PASSWORD_HINT, PIN_HINT } from "@outlett/validators/accounts";

/** Temporary credential for a new account: a 6-digit PIN, or a password for owners. */
export function CredentialField({ role, className, name = "password" }: { role: string; className?: string; name?: string }) {
  const owner = role === "OWNER";
  return (
    <label className={className ?? "text-sm font-medium"}>
      {owner ? "Temporary password" : "Temporary PIN"}
      {owner ? (
        <Input key="password" className="mt-1.5" name={name} type="password" autoComplete="new-password" required />
      ) : (
        <Input key="pin" className="mt-1.5 font-mono tracking-widest" name={name} type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="off" placeholder="6 digits" required />
      )}
      <span className="mt-1 block text-xs font-normal text-muted-foreground">{owner ? PASSWORD_HINT : `${PIN_HINT} Staff sign in with their username and this PIN.`}</span>
    </label>
  );
}
