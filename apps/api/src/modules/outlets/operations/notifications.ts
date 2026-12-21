import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext } from "../../auth/session";
import { getNotifications } from "../services/notifications";

/** Read-only: the live notification list for the bell panel. */
export async function getNotificationsAction(outletSlug: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  try {
    return { ok: true as const, items: await getNotifications(ctx) };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false as const, message: error.message, items: [] };
    console.error(error);
    return { ok: false as const, message: "Couldn't load notifications.", items: [] };
  }
}
