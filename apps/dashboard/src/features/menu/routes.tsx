import { lazy } from "react";
import type { RouteObject } from "react-router";

import { LegacyDineInRedirect } from "./legacy-dine-in-redirect";
const RecipesPage = lazy(() => import("./recipes-page"));
const MenuCategoriesPage = lazy(() => import("./categories-page"));
const MenuTaxesPage = lazy(() => import("./taxes-page"));
const MenuTablesPage = lazy(() => import("./tables-page"));
const MenuVariantsPage = lazy(() => import("./variants-page"));
const MenuItemsPage = lazy(() => import("./items-page"));
const MenuIndex = lazy(() => import("./menu-page"));

export const legacyDineInRoutes: RouteObject[] = [
  { path: "dine-in/:tableId", element: <LegacyDineInRedirect /> },
];

export const menuOutletRoutes: RouteObject[] = [
  { path: "inventory/recipes", element: <RecipesPage /> },
  { path: "menu/categories", element: <MenuCategoriesPage /> },
  { path: "menu/variants", element: <MenuVariantsPage /> },
  { path: "menu/taxes", element: <MenuTaxesPage /> },
  { path: "menu/tables", element: <MenuTablesPage /> },
  { path: "menu/items", element: <MenuItemsPage /> },
  { path: "menu", element: <MenuIndex /> },
];
