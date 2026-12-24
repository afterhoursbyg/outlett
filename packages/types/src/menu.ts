export type MenuTax = { id: string; name: string; percent: string };
export type MenuTaxesData = { taxes: MenuTax[]; canWrite: boolean };
export type RecipeLine = { itemId: string; code: string; name: string; unit: string; kind: "RAW_MATERIAL" | "PRODUCT"; qty: string; /** qty × average cost; null when the item has no cost yet. */ cost: string | null };

export type MenuItemRow = {
  id: string;
  name: string;
  price: string | null;
  /** Percent added on top of the price when billed. */
  taxId?: string | null;
  taxIds: string[];
  taxPercent: string;
  shortCode: string | null;
  categoryId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string | null;
  lines: RecipeLine[];
  /** Ingredient cost of one portion; null when there is no recipe. */
  recipeCost: string | null;
  details: MenuDetails;
};

export type MenuCategoryRow = { id: string; name: string; count: number };

export type MenuVariantOption = { id: string; name: string; active: boolean };
export type MenuVariant = { id: string; catalogId?: string; catalogActive?: boolean; name: string; price: string; active: boolean; unavailableAreas: string[] };
export type MenuDetails = {
  displayName?: string;
  description?: string;
  dietary?: "Veg" | "Non-Veg" | "Egg";
  spice?: number;
  tags?: string[];
  descriptionTag?: string;
  unavailableAreas?: string[];
  variants?: MenuVariant[];
};

export type DineInMenu = {
  outlet: string;
  location: string;
  table: string;
  items: { id: string; name: string; category: string | null; price: string | null; details: MenuDetails; available?: boolean; options?: DineInOption[] }[];
};

export type DineInOption = { id?: string; name: string; price: string };
export type DineInRequestLine = { menuItemId: string; variantId?: string; qty: number; name: string; price: string };
export type DineInRequest = { id: string; items: DineInRequestLine[] };

export const DINE_IN_ORIGIN = "https://dinein.outlett.in";
export const DINE_IN_DEV_PORT = "3004";
export const DINE_IN_SESSION_MS = 2 * 60 * 60_000;
export type DineInOrderingStatus = {
  session: { token: string; expiresAt: number } | null;
  awaitingReview: boolean;
};

export function isGuestOrderingUnlocked(ordering: { version?: number; expiresAt: number } | null | undefined, now = Date.now()) {
  return ordering?.version === 2 && ordering.expiresAt > now;
}

export type DineInOrdering = {
  version?: 2;
  nonce: string;
  expiresAt: number;
  submittedIds: string[];
  pending: DineInRequest | null;
  orderId?: string;
  locked?: boolean;
};

/** An open order supplies a session unless staff explicitly locked that order's table. */
export function resolveGuestOrdering(ordering: DineInOrdering | null, openOrderId?: string, now = Date.now()): DineInOrdering | null {
  if (!openOrderId) return ordering?.orderId ? null : ordering;
  if (ordering?.orderId === openOrderId && ordering.locked) return ordering;
  const current = ordering?.version === 2 && (!ordering.orderId || ordering.orderId === openOrderId) ? ordering : null;
  const existingNonce = current?.orderId || isGuestOrderingUnlocked(current, now) ? current?.nonce : undefined;
  return {
    version: 2,
    orderId: openOrderId,
    nonce: existingNonce ?? `order:${openOrderId}`,
    expiresAt: now + DINE_IN_SESSION_MS,
    pending: current?.pending ?? null,
    submittedIds: current?.submittedIds ?? [],
  };
}

export const menuAreaKey = (area: string) => `dine-in:${area.trim().toLowerCase()}`;

export const isMenuVariantActive = (variant: MenuVariant) => variant.active && variant.catalogActive !== false;

export function menuOptions(item: { name: string; price: string | null; details: MenuDetails }, area?: string) {
  const available = (blocked?: string[]) => !area || !blocked?.includes(area);
  const options: { id?: string; name: string; price: string }[] = [];
  const variants = item.details.variants ?? [];
  if (!variants.length && item.price !== null && available(item.details.unavailableAreas)) {
    options.push({ name: item.name, price: item.price });
  }
  for (const variant of variants) {
    if (isMenuVariantActive(variant) && available(variant.unavailableAreas)) options.push({ id: variant.id, name: `${item.name} · ${variant.name}`, price: variant.price });
  }
  return options;
}
