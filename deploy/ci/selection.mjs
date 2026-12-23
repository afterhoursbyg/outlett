import { execFileSync } from "node:child_process";
import { changes, selectApplications } from "../cloudflare-plan.mjs";

const [base, head, mode] = process.argv.slice(2);
let apps;
try {
  execFileSync("git", ["merge-base", "--is-ancestor", base, head], { stdio: "ignore" });
  apps = selectApplications(changes(base, head, mode === "push"));
} catch {
  apps = ["dashboard", "billing", "captain", "dinein", "api"];
}
console.log(`apps=${apps.join(" ")}`);
console.log(`api=${apps.includes("api")}`);
