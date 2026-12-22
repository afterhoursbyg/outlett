import { lazy } from "react";
import type { RouteObject } from "react-router";

const GuestMenuPage = lazy(() => import("./dine-in-page"));
const RecipesPage = lazy(() => import("./recipes-page"));
const MenuCategoriesPage = lazy(() => import("./categories-page"));
const MenuTablesPage = lazy(() => import("./tables-page"));
const MenuVariantsPage = lazy(() => import("./variants-page"));
const MenuItemsPage = lazy(() => import("./items-page"));
const MenuIndex = lazy(() => import("./menu-page"));

export const menuRoutes: RouteObject[] = [
  { path: "dine-in/:tableId", element: <GuestMenuPage /> },
];

export const menuOutletRoutes: RouteObject[] = [
  { path: "inventory/recipes", element: <RecipesPage /> },
  { path: "menu/categories", element: <MenuCategoriesPage /> },
  { path: "menu/variants", element: <MenuVariantsPage /> },
  { path: "menu/tables", element: <MenuTablesPage /> },
  { path: "menu/items", element: <MenuItemsPage /> },
  { path: "menu", element: <MenuIndex /> },
];
