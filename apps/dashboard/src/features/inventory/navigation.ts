import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Boxes,
  CalendarCheck,
  FileBarChart,
  Package,
  PackageCheck,
  Ruler,
  ShoppingCart,
  Tags,
  Truck,
} from "lucide-react";

import type { Permission } from "@outlett/auth/permissions";

export type NavCounts = { incoming: number; approvals: number; low: number; /** Salary changes waiting for the accountant. */ requests: number; /** Sale changes waiting for the accountant. */ sales: number };

export type NavItem = {
  label: string;
  /** Path below /outlet/<slug>. */
  href: string;
  icon: typeof Boxes;
  permissions: Permission[];
  badge?: keyof NavCounts;
  /** Hidden unless the current location qualifies: productStock = a sub-outlet with product stock on; subOutlet = any sub-outlet (not Outlet Store). */
  requires?: "productStock" | "subOutlet";
  /** One line for the Inventory overview page. */
  description?: string;
  /** Active only on this exact page, not on pages below it. */
  exact?: boolean;
};

/** A group of pages inside Inventory; groups with more than one page show their title as a heading. */
export type NavGroup = { title: string; items: NavItem[] };

/** Vendors sits in the outer menu and keeps its /inventory/vendors address. */
export const vendorsItem: NavItem = { label: "Vendors", href: "/inventory/vendors", icon: Truck, permissions: ["supplier:write", "supplier:read"], description: "Who you buy from, payment terms and how to pay them." };

/**
 * Sidebar links under Inventory, grouped by job. The catalog set-up
 * (raw materials, categories, units) sits last because it changes least.
 */
export const inventoryGroups: NavGroup[] = [
  {
    title: "Daily operations",
    items: [
      { label: "Stock", href: "/inventory/stock", icon: Boxes, permissions: ["stock:read"], badge: "low", description: "On-hand quantity and value of every raw material." },
      { label: "Transfers", href: "/inventory/transfers", icon: ArrowLeftRight, permissions: ["transfer:send", "transfer:accept"], badge: "incoming", description: "Issue outlet stock to sub-outlets, transfer products between sub-outlets and view the log." },
      { label: "Purchases", href: "/inventory/purchases", icon: ShoppingCart, permissions: ["purchase:post", "purchase:read"], description: "Record stock bought in." },
      { label: "Wastage", href: "/inventory/wastage", icon: AlertTriangle, permissions: ["wastage:write", "wastage:request"], badge: "approvals", description: "Log spoilage and breakage; approve large write-offs." },
      { label: "Closing", href: "/inventory/closing", icon: CalendarCheck, permissions: ["closing:submit"], description: "Close the day; closing stock becomes tomorrow's opening." },
    ],
  },
  {
    title: "Insights",
    items: [
      { label: "Reports", href: "/inventory/reports", icon: FileBarChart, permissions: ["reports:read"], description: "Every stock movement, filtered by date and type." },
    ],
  },
  {
    title: "Catalog",
    items: [
      { label: "Raw materials", href: "/inventory/raw-materials", icon: Package, permissions: ["inventory:catalog:write"], description: "RM codes, base units, low stock alerts and par levels." },
      { label: "Products", href: "/inventory/products", icon: PackageCheck, permissions: ["item:write"], requires: "productStock", description: "Finished goods with their own stock, codes and par levels." },
      { label: "Item recipes", href: "/inventory/recipes", icon: BookOpen, permissions: ["item:write"], requires: "subOutlet", description: "What goes into one portion of each menu item on the sub-outlet's menu." },
      { label: "Categories", href: "/inventory/categories", icon: Tags, permissions: ["inventory:catalog:write"], description: "Group raw materials for reports and counts." },
      { label: "Units", href: "/inventory/units", icon: Ruler, permissions: ["inventory:catalog:write"], description: "Base units such as kg, l and pc." },
    ],
  },
];
