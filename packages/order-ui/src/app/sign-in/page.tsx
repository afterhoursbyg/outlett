"use client";

import {
  ArrowLeft,
  Building2,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  ReceiptText,
} from "lucide-react";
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
import { authClient } from "@outlett/auth/client";
import { toInternalUsername } from "@core/lib/outlet-username";
import type { BillingAppMode } from "@outlett/auth/billing-permissions";

import { checkOutletCode, resolveSignedInDestination } from "./actions";

type Step = "outlet" | "credentials" | "two-factor";

export default function SignInPage({ mode }: { mode: BillingAppMode }) {
  const [step, setStep] = useState<Step>("outlet");
  const [outletCode, setOutletCode] = useState("");
  const [outletName, setOutletName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  // Staff sign in with a 6-digit PIN; owners and platform admins use their password.
  const [usePassword, setUsePassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const secretRef = useRef<HTMLInputElement>(null);

  async function finishSignIn() {
    const result = await resolveSignedInDestination(outletCode, mode);
    if (!result.ok) {
      await authClient.signOut();
      setError(result.message);
      setPending(false);
      return;
    }
    // Full page load so no state or cached page from a previous session carries over.
    window.location.replace(result.destination);
  }

  async function submitOutlet(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const result = await checkOutletCode(outletCode);
    setPending(false);
    if (!result.ok) return setError(result.message);
    setOutletCode(result.code);
    setOutletName(result.name);
    setUsePassword(result.code === "ADMIN");
    setStep("credentials");
  }

  async function submitCredentials(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const login = identifier.includes("@")
      ? await authClient.signIn.email({
          email: identifier.trim().toLowerCase(),
          password,
        })
      : await authClient.signIn.username({
          username:
            outletCode === "ADMIN"
              ? identifier.trim().toLowerCase()
              : toInternalUsername(outletCode, identifier),
          password,
        });
    // Never keep the password or PIN around after an attempt, whatever the outcome.
    setPassword("");

    if (login.error) {
      const secret = usePassword ? "password" : "PIN";
      // Staff accounts lock after repeated wrong PINs: the server says how many tries remain once few are left.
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
              ? "This account is locked after too many wrong attempts. Ask an owner to unlock it or reset your PIN."
              : typeof attemptsLeft === "number"
                ? `Your username or ${secret} is incorrect. ${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} left before this account is locked.`
                : `Your username or ${secret} is incorrect. Please try again.`,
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

  async function submitTwoFactor(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const result = await authClient.twoFactor.verifyTotp({
      code: otp,
      trustDevice: true,
    });
    if (result.error) {
      setError("That verification code is invalid or has expired.");
      setPending(false);
      return;
    }
    await finishSignIn();
  }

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
            {error && (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/40 dark:bg-red-400/12 dark:text-red-300"
              >
                {error}
              </p>
            )}
            {step === "outlet" && (
              <form onSubmit={submitOutlet} className="space-y-4">
                <label className="block text-sm font-medium">
                  Outlet ID
                  <Input
                    value={outletCode}
                    onChange={(event) => setOutletCode(event.target.value)}
                    className="mt-2 font-mono uppercase"
                    placeholder="1001"
                    autoComplete="off"
                    required
                    autoFocus
                  />
                </label>
                <Button className="w-full" disabled={pending}>
                  {pending && <Loader2 className="animate-spin" />}Continue
                </Button>
              </form>
            )}
            {step === "credentials" && (
              <form onSubmit={submitCredentials} className="space-y-4">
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
                  Username or email
                  <Input
                    className="mt-2"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    autoComplete="username"
                    required
                    autoFocus
                  />
                </label>
                {usePassword ? (
                  <label className="block text-sm font-medium">
                    Password
                    <Input
                      ref={secretRef}
                      className="mt-2"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </label>
                ) : (
                  <label className="block text-sm font-medium">
                    PIN
                    <Input
                      ref={secretRef}
                      className="mt-2 text-center font-mono text-lg tracking-[0.5em]"
                      type="password"
                      value={password}
                      onChange={(event) =>
                        setPassword(
                          event.target.value.replace(/\D/g, "").slice(0, 6),
                        )
                      }
                      inputMode="numeric"
                      autoComplete="current-password"
                      placeholder="••••••"
                      required
                    />
                  </label>
                )}
                <Button
                  className="w-full"
                  disabled={pending || (!usePassword && password.length !== 6)}
                >
                  {pending && <Loader2 className="animate-spin" />}Sign in
                  securely
                </Button>
                {outletCode !== "ADMIN" && (
                  <button
                    type="button"
                    onClick={() => {
                      setUsePassword((v) => !v);
                      setPassword("");
                      setError("");
                    }}
                    className="block w-full text-center text-sm font-medium text-primary"
                  >
                    {usePassword
                      ? "Staff? Sign in with your PIN"
                      : "Owner? Sign in with your password"}
                  </button>
                )}
              </form>
            )}
            {step === "two-factor" && (
              <form onSubmit={submitTwoFactor} className="space-y-4">
                <label className="block text-sm font-medium">
                  Authentication code
                  <Input
                    className="mt-2 text-center font-mono text-lg tracking-[0.4em]"
                    value={otp}
                    onChange={(event) =>
                      setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    required
                    autoFocus
                  />
                </label>
                <Button
                  className="w-full"
                  disabled={pending || otp.length !== 6}
                >
                  {pending && <Loader2 className="animate-spin" />}Verify and
                  continue
                </Button>
              </form>
            )}
            <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">
              After 5 wrong PINs an account is locked; ask the owner to unlock
              it.
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
