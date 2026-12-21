import { loadRecipesData } from "../queries/inventory-recipes";
import { respond } from "../../../server/http";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadRecipesData(params));
}
