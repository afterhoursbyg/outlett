export type RecipeLine = { itemId: string; code: string; name: string; unit: string; kind: "RAW_MATERIAL" | "PRODUCT"; qty: string; /** qty × average cost; null when the item has no cost yet. */ cost: string | null };

export type MenuItemRow = {
  id: string;
  name: string;
  price: string | null;
  /** Percent added on top of the price when billed. */
  taxPercent: string;
  shortCode: string | null;
  categoryId: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string | null;
  lines: RecipeLine[];
  /** Ingredient cost of one portion; null when there is no recipe. */
  recipeCost: string | null;
  details: MenuDetails;
};

export type MenuCategoryRow = { id: string; name: string; count: number };

export type MenuVariant = { id: string; name: string; price: string; active: boolean; unavailableAreas: string[] };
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
  items: { id: string; name: string; category: string | null; price: string | null; details: MenuDetails }[];
};

export const menuAreaKey = (area: string) => `dine-in:${area.trim().toLowerCase()}`;

export function menuOptions(item: { name: string; price: string | null; details: MenuDetails }, area?: string) {
  const available = (blocked?: string[]) => !area || !blocked?.includes(area);
  const options: { id?: string; name: string; price: string }[] = [];
  if (item.price !== null && available(item.details.unavailableAreas)) options.push({ name: item.name, price: item.price });
  for (const variant of item.details.variants ?? []) {
    if (variant.active && available(variant.unavailableAreas)) options.push({ id: variant.id, name: `${item.name} · ${variant.name}`, price: variant.price });
  }
  return options;
}
