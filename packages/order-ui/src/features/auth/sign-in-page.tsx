"use client";

import { Form } from "@ui/form";
import {
  ArrowLeft,
  Building2,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  ReceiptText,
} from "lucide-react";
import { useSearchParams } from "react-router";
import { useRef, useState } from "react";

import { Button } from "@ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@ui/card";
import { Input } from "@ui/input";
import { PasswordInput } from "@ui/password-input";
import { authClient } from "@outlett/auth/client";
import { toInternalUsername } from "@core/lib/outlet-username";
import type { BillingAppMode } from "@outlett/auth/billing-permissions";

import { checkOutletCode, resolveSignedInDestination } from "./api";

type Step = "outlet" | "credentials" | "two-factor" | "app-pin";

export default function SignInPage({ mode }: { mode: BillingAppMode }) {
  const [search] = useSearchParams();
  const requestedOutlet = search.get("appPin") ?? "";
  const [step, setStep] = useState<Step>(/^[0-9]{6}$/.test(requestedOutlet) ? "app-pin" : "outlet");
  const [outletCode, setOutletCode] = useState(requestedOutlet);
  const [appPin, setAppPin] = useState("");
  const [outletName, setOutletName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const secretRef = useRef<HTMLInputElement>(null);

  async function finishSignIn(pin?: string) {
    const result = await resolveSignedInDestination(outletCode, mode, pin);
    if (!result.ok) {
      if (pin === undefined) await authClient.signOut();
      setError(result.message);
      setPending(false);
      return;
    }
    if (result.requiresPin) {
      setStep("app-pin");
      setPending(false);
      return;
    }
    // Full page load so no state or cached page from a previous session carries over.
    window.location.replace(result.destination);
  }

  async function submitOutlet() {
    setPending(true);
    setError("");
    try {
      const result = await checkOutletCode(outletCode);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOutletCode(result.code);
      setOutletName(result.name);
      setStep("credentials");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not check the Outlet ID.");
    } finally {
      setPending(false);
    }
  }

  const usesEmail = identifier.includes("@");

  async function submitCredentials() {
    if (usesEmail ? !password : !/^[0-9]{6}$/.test(password)) return;
    setPending(true);
    setError("");
    const login = usesEmail
      ? await authClient.signIn.email({ email: identifier.trim().toLowerCase(), password })
      : await authClient.signIn.username({ username: toInternalUsername(outletCode, identifier), password });
    // Never keep the password or PIN around after an attempt, whatever the outcome.
    setPassword("");

    if (login.error) {
      // Staff accounts lock after repeated incorrect credentials: the server says how many tries remain once few are left.
      const { code, attemptsLeft } = login.error as {
        code?: string;
        attemptsLeft?: number;
      };
      setError(
        login.error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : login.error.status && login.error.status >= 500
            ? "Sign-in is unavailable right now. Please try again in a moment."
            : code === "ACCOUNT_LOCKED"
              ? "This account is locked after too many wrong attempts. Ask an owner to unlock it."
              : typeof attemptsLeft === "number"
                ? `Your sign-in details are incorrect. ${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} left before this account is locked.`
                : `Your sign-in details are incorrect. Please try again.`,
      );
      setPending(false);
      // Ready for the next try: the field is empty and focused.
      requestAnimationFrame(() => secretRef.current?.focus());
      return;
    }
    if (
      login.data &&
      "twoFactorRedirect" in login.data &&
      login.data.twoFactorRedirect
    ) {
      setStep("two-factor");
      setPending(false);
      return;
    }
    await finishSignIn();
  }

  async function submitTwoFactor() {
    setPending(true);
    setError("");
    const result = useRecoveryCode
      ? await authClient.twoFactor.verifyBackupCode({ code: otp.trim() })
      : await authClient.twoFactor.verifyTotp({ code: otp });
    if (result.error) {
      setError("That verification code is invalid or has expired.");
      setPending(false);
      return;
    }
    await finishSignIn();
  }

  async function submitAppPin() {
    setPending(true);
    setError("");
    try {
      await finishSignIn(appPin);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not verify the app PIN.");
    } finally {
      setAppPin("");
      setPending(false);
    }
  }

  const appName = mode === "captain" ? "Captain" : "Billing";
  const copy =
    step === "outlet"
      ? {
          title: "Find your outlet",
          description: "Enter the Outlet ID provided by your owner.",
          icon: Building2,
        }
      : step === "credentials"
        ? {
            title: "Welcome back",
            description: `Sign in to ${outletName}.`,
            icon: LockKeyhole,
          }
        : step === "app-pin"
          ? { title: `Enter your ${appName} PIN`, description: "Use the six-digit PIN set for this app.", icon: LockKeyhole }
          : {
            title: "Two-step verification",
            description:
              "Enter the six-digit code from your authenticator app.",
            icon: ShieldCheck,
          };
  const Icon = copy.icon;

  return (
    <main className="grid min-h-screen place-items-center bg-secondary/50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-7 flex items-center justify-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ReceiptText className="size-5" />
          </div>
          <div>
            <p className="text-lg font-semibold leading-none">Outlett</p>
            <p className="mt-1 text-xs text-muted-foreground">{mode === "captain" ? "Captain" : "Billing"}</p>
          </div>
        </div>
        <Card>
          <CardHeader>
            <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
              <Icon className="size-5" />
            </div>
            <CardTitle>{copy.title}</CardTitle>
            <CardDescription>{copy.description}</CardDescription>
          </CardHeader>
          <CardContent>
            {step === "outlet" && (
              <Form onSubmit={submitOutlet} className="space-y-4">
                <label className="block text-sm font-medium">
                  Outlet ID
                  <Input
                    value={outletCode}
                    onChange={(event) => { setOutletCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6)); setError(""); }}
                    className="mt-2 font-mono"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    data-pattern-error="Enter a six-digit Outlet ID."
                    placeholder="123456"
                    autoComplete="off"
                    error={error}
                    required
                    autoFocus
                  />
                </label>
                <Button type="submit" className="w-full" disabled={pending}>
                  {pending && <Loader2 className="animate-spin" />}Continue
                </Button>
              </Form>
            )}
            {step === "credentials" && (
              <Form onSubmit={submitCredentials} className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setStep("outlet");
                    setPassword("");
                    setError("");
                  }}
                  className="flex items-center gap-2 text-sm font-medium text-primary"
                >
                  <ArrowLeft className="size-4" />
                  Change outlet
                </button>
                <label className="block text-sm font-medium">
                  Email or username
                  <Input
                    className="mt-2"
                    value={identifier}
                    onChange={(event) => { setIdentifier(event.target.value); setError(""); }}
                    autoComplete="username"
                    required
                    autoFocus
                  />
                </label>
                <PasswordInput
                  label={usesEmail ? "Password" : "PIN"}
                  ref={secretRef}
                  className="mt-2"
                  value={password}
                  onChange={(event) => { setPassword(usesEmail ? event.target.value : event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
                  inputMode={usesEmail ? "text" : "numeric"}
                  pattern={usesEmail ? undefined : "[0-9]{6}"}
                  data-pattern-error={usesEmail ? undefined : "Enter a six-digit PIN."}
                  autoComplete="current-password"
                  error={error}
                  required
                />
                <Button type="submit"
                  className="w-full"
                  disabled={pending}
                >
                  {pending && <Loader2 className="animate-spin" />}Sign in
                  securely
                </Button>
              </Form>
            )}
            {step === "two-factor" && (
              <Form onSubmit={submitTwoFactor} className="space-y-4">
                <label className="block text-sm font-medium">
                  {useRecoveryCode ? "Recovery code" : "Authentication code"}
                  <Input
                    className="mt-2 text-center font-mono text-lg tracking-[0.4em]"
                    value={otp}
                    onChange={(event) => {
                      setOtp(useRecoveryCode ? event.target.value : event.target.value.replace(/\D/g, "").slice(0, 6));
                      setError("");
                    }}
                    inputMode={useRecoveryCode ? "text" : "numeric"}
                    autoComplete="one-time-code"
                    error={error}
                    pattern={useRecoveryCode ? ".*\\S.*" : "[0-9]{6}"}
                    data-pattern-error={useRecoveryCode ? "Enter your recovery code." : "Enter a six-digit authentication code."}
                    required
                    autoFocus
                  />
                </label>
                <Button type="submit"
                  className="w-full"
                  disabled={pending}
                >
                  {pending && <Loader2 className="animate-spin" />}Verify and
                  continue
                </Button>
                <Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={() => { setUseRecoveryCode(!useRecoveryCode); setOtp(""); setError(""); }}>
                  {useRecoveryCode ? "Use authenticator code" : "Use a recovery code"}
                </Button>
              </Form>
            )}
            {step === "app-pin" && (
              <Form onSubmit={submitAppPin} className="space-y-4">
                <PasswordInput label={`${appName} PIN`} value={appPin} inputMode="numeric" pattern="[0-9]{6}"
                  onChange={(event) => { setAppPin(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
                  autoComplete="off" error={error} required autoFocus />
                <Button type="submit" className="w-full" disabled={pending}>
                  {pending && <Loader2 className="animate-spin" />}Continue
                </Button>
                <Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={async () => {
                  await authClient.signOut();
                  setAppPin("");
                  setError("");
                  setStep("outlet");
                }}>Sign in again</Button>
              </Form>
            )}
            {step !== "app-pin" && <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">
              Staff accounts lock after five incorrect sign-in attempts. Ask the owner to unlock the account.
            </p>}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
