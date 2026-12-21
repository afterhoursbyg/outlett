import { loadMenuItemsData } from "../queries/menu-items";
import { respond } from "../../../server/http";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadMenuItemsData(params));
}
