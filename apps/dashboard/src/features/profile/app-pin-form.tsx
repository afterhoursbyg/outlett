import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { BillingRole } from "@outlett/auth/billing-permissions";
import { Button } from "@ui/button";
import { Form } from "@ui/form";
import { PasswordInput } from "@ui/password-input";
import { notify } from "@ui/toast";

import { changeAppPinAction } from "@/features/billing/api";

export function AppPinForm({ outletSlug, role }: { outletSlug: string; role: BillingRole }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [formKey, setFormKey] = useState(0);

  return (
    <Form key={formKey} className="space-y-4" validate={(data) => ({
      confirmPin: data.get("pin") === data.get("confirmPin") ? undefined : "The PINs do not match.",
    })} onSubmit={async (data) => {
      setPending(true);
      setMessage("");
      try {
        const result = await changeAppPinAction(outletSlug, role, String(data.get("password") ?? ""), String(data.get("pin") ?? ""));
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        setFormKey((current) => current + 1);
        notify(result.message);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Could not change the PIN.");
      } finally {
        setPending(false);
      }
    }}>
      <PasswordInput label="Current Dashboard password" name="password" autoComplete="current-password" maxLength={128} required />
      <PasswordInput label="New PIN" name="pin" inputMode="numeric" pattern="[0-9]{6}" autoComplete="new-password" required />
      <PasswordInput label="Confirm new PIN" name="confirmPin" inputMode="numeric" pattern="[0-9]{6}" autoComplete="new-password" required />
      {message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{message}</p>}
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save PIN</Button>
    </Form>
  );
}
