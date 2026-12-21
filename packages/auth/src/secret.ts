// Keep existing installations' Better Auth secret when both names are set.
export const authSecret = process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET;
