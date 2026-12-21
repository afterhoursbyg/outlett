import type { MountRoute } from "../../server/express-route";
import * as dashboardMenuOperationRoute from "./controllers/menu-operation";
import * as dashboardOutletInventoryRecipesRoute from "./controllers/recipes";
import * as dashboardOutletMenuCategoriesRoute from "./controllers/categories";
import * as dashboardOutletMenuItemsRoute from "./controllers/items";
import * as dineInRoute from "./controllers/dine-in";

export function registerMenuRoutes(mount: MountRoute) {
  mount("/api/dashboard/menu/:operation", dashboardMenuOperationRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/recipes", dashboardOutletInventoryRecipesRoute);
  mount("/api/dashboard/outlet/:outletSlug/menu/categories", dashboardOutletMenuCategoriesRoute);
  mount("/api/dashboard/outlet/:outletSlug/menu/items", dashboardOutletMenuItemsRoute);
  mount("/api/dine-in/:tableId", dineInRoute);
}
