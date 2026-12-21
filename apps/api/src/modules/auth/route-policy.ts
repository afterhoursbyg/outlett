const authMethods = new Map([
  ["/get-session", "GET"],
  ["/sign-in/email", "POST"],
  ["/sign-in/username", "POST"],
  ["/sign-out", "POST"],
  ["/change-password", "POST"],
  ["/two-factor/enable", "POST"],
  ["/two-factor/disable", "POST"],
  ["/two-factor/verify-totp", "POST"],
  ["/two-factor/verify-backup-code", "POST"],
]);

export function allowedAuthPath(pathname: string, method: string) {
  const prefix = "/api/auth";
  if (!pathname.startsWith(prefix)) return null;
  const path = pathname.slice(prefix.length);
  return authMethods.get(path) === method ? path : null;
}
