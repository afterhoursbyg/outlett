import { eq } from "drizzle-orm";

import { db } from "@outlett/database";
import { users } from "@outlett/database/schema";
import { toInternalUsername } from "@core/lib/outlet-username";
import { auth } from "@outlett/auth/auth";

type ProvisionUserInput = {
  name: string;
  email: string;
  password: string;
  outletCode?: string;
  username?: string;
};

export async function provisionAuthUser(input: ProvisionUserInput) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existing) return { userId: existing.id, created: false };

  const internalUsername = input.outletCode && input.username ? toInternalUsername(input.outletCode, input.username) : undefined;
  const result = await auth.api.signUpEmail({
    body: {
      name: input.name.trim(),
      email: normalizedEmail,
      password: input.password,
      username: internalUsername,
      displayUsername: input.username?.trim(),
    },
  });
  if (!result.user?.id) throw new Error("Unable to create the user account.");
  await db.update(users).set({ mustChangePassword: true }).where(eq(users.id, result.user.id));
  return { userId: result.user.id, created: true };
}
