import type { MountRoute } from "../../server/express-route";
import * as dashboardMenuOperationRoute from "./controllers/menu-operation";
import * as dashboardOutletInventoryRecipesRoute from "./controllers/recipes";
import * as dashboardOutletMenuCategoriesRoute from "./controllers/categories";
import * as dashboardOutletMenuItemsRoute from "./controllers/items";
import * as dashboardOutletMenuVariantsRoute from "./controllers/variants";
import * as dashboardOutletMenuTablesRoute from "./controllers/tables";
import * as dineInRoute from "./controllers/dine-in";

export function registerMenuRoutes(mount: MountRoute) {
  mount("/api/dashboard/menu/:operation", dashboardMenuOperationRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/recipes", dashboardOutletInventoryRecipesRoute);
  mount("/api/dashboard/outlet/:outletSlug/menu/categories", dashboardOutletMenuCategoriesRoute);
  mount("/api/dashboard/outlet/:outletSlug/menu/items", dashboardOutletMenuItemsRoute);
  mount("/api/dashboard/outlet/:outletSlug/menu/variants", dashboardOutletMenuVariantsRoute);
  mount("/api/dashboard/outlet/:outletSlug/menu/tables", dashboardOutletMenuTablesRoute);
  mount("/api/dine-in/:tableId", { GET: dineInRoute.GET });
  mount("/api/dine-in/:tableId/status", { GET: dineInRoute.GET_STATUS });
  mount("/api/dine-in/:tableId/:operation", { POST: dineInRoute.POST });
}
