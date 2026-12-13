import { createAuthClient } from "better-auth/client";
import { adminClient, twoFactorClient, usernameClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: typeof window === "undefined" ? undefined : window.location.origin,
  disableDefaultFetchPlugins: true,
  plugins: [usernameClient(), twoFactorClient(), adminClient()],
});
