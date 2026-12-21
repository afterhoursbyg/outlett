import { loadMenuCategoriesData } from "../queries/menu-categories";
import { respond } from "../../../server/http";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadMenuCategoriesData(params));
}
