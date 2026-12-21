import { loadProfileData } from "../queries/account-profile";
import { respond } from "../../../server/http";

export function GET() {
  return respond(async () => loadProfileData());
}
