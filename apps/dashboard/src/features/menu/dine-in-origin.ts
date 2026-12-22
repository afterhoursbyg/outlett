import { DINE_IN_DEV_PORT, DINE_IN_ORIGIN } from "@outlett/types/menu";

export function dineInOrigin() {
  if (!import.meta.env.DEV) return DINE_IN_ORIGIN;
  const origin = new URL(window.location.origin);
  origin.port = DINE_IN_DEV_PORT;
  return origin.origin;
}

export function dineInMenuUrl(tableId: string) {
  return new URL(`/dine-in/${encodeURIComponent(tableId)}`, dineInOrigin()).href;
}
