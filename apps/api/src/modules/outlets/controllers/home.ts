import { respond } from "../../../server/http";
import { loadDashboardHome } from "../queries/home";

export function GET() {
  return respond(loadDashboardHome);
}
