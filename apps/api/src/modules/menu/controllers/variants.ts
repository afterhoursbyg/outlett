import { respond } from "../../../server/http";
import { loadMenuVariantsData } from "../queries/menu-variants";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(() => loadMenuVariantsData(params));
}
