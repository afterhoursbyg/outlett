import { apiOrigin } from "@outlett/api-client/origin";
import { createAuthClient } from "better-auth/client";
import { adminClient, twoFactorClient, usernameClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: apiOrigin,
  fetchOptions: { credentials: "include" },
  disableDefaultFetchPlugins: true,
  plugins: [usernameClient(), twoFactorClient(), adminClient()],
});
