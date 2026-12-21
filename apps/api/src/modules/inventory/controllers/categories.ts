import { loadCategoriesData } from "../queries/inventory-categories";
import { respond } from "../../../server/http";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadCategoriesData(params));
}
