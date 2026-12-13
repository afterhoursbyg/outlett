import { loadProfileData } from "@/server/dashboard/account-profile";
import { respond } from "@/server/http";

export function GET() {
  return respond(async () => loadProfileData());
}
