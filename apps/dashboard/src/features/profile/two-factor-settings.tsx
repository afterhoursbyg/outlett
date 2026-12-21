import { Form } from "@ui/form";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authClient } from "@outlett/auth/client";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { PasswordInput } from "@ui/password-input";

export function TwoFactorSettings() {
  const session = useQuery({
    queryKey: ["security-settings"],
    queryFn: async () => {
      const result = await authClient.getSession();
      if (result.error) throw new Error(result.error.message || "Security settings are unavailable.");
      return result.data;
    },
    staleTime: 0,
    gcTime: 0,
  });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ key: string; backupCodes: string[] } | null>(null);
  const [recovery, setRecovery] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const enabled = session.data?.user.twoFactorEnabled;

  async function submit() {
    setPending(true);
    setMessage("");
    try {
      if (setup) {
        const result = await authClient.twoFactor.verifyTotp({ code });
        if (result.error) throw new Error(result.error.message || "The code could not be verified.");
        setRecovery(setup.backupCodes);
        setSetup(null);
        setCode("");
        setMessage("Two-step verification is enabled.");
      } else if (enabled) {
        const result = await authClient.twoFactor.disable({ password });
        if (result.error) throw new Error(result.error.message || "Two-step verification could not be disabled.");
        setRecovery([]);
        setMessage("Two-step verification is disabled.");
      } else {
        const result = await authClient.twoFactor.enable({ password });
        if (result.error || result.data?.method !== "totp") throw new Error(result.error?.message || "Setup could not be started.");
        const key = new URL(result.data.totpURI).searchParams.get("secret");
        if (!key) throw new Error("The setup key is unavailable.");
        setSetup({ key, backupCodes: result.data.backupCodes });
      }
      setPassword("");
      await session.refetch();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Two-step verification could not be updated.");
    } finally {
      setPending(false);
    }
  }

  if (!session.data) {
    return <p className="text-sm text-muted-foreground">{session.isPending ? "Loading security settings…" : "Sign in again to manage two-step verification."}</p>;
  }

  return (
    <div className="space-y-4">
      <Form onSubmit={submit} className="space-y-3">
        {setup ? (
          <>
            <p className="text-sm">Add a time-based account in your authenticator app with this setup key.</p>
            <code className="block break-all rounded-md bg-muted p-3">{setup.key}</code>
            <label className="block text-sm">
              Six-digit authenticator code
              <Input className="mt-1" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} required />
            </label>
          </>
        ) : (
          <PasswordInput label="Current password" labelClassName="font-normal" className="mt-1" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        )}
        <Button type="submit" disabled={pending}>{setup ? "Verify and enable" : enabled ? "Disable two-step verification" : "Set up authenticator"}</Button>
      </Form>
      {message && <p role="status" className="text-sm">{message}</p>}
      {recovery.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm">Save these one-time recovery codes somewhere you can reach if you lose your authenticator.</p>
          <ul className="grid grid-cols-2 gap-1 rounded-md bg-muted p-3 font-mono text-sm">
            {recovery.map((backupCode) => <li key={backupCode}>{backupCode}</li>)}
          </ul>
          <Button variant="outline" onClick={() => setRecovery([])}>Hide recovery codes</Button>
        </div>
      )}
    </div>
  );
}
