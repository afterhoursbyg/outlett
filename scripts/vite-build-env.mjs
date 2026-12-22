const publicOrigins = ["VITE_API_URL", "VITE_BILLING_URL", "VITE_CAPTAIN_URL"];

/**
 * @param {"serve" | "build"} command
 * @param {string} localEnvDir
 * @param {NodeJS.ProcessEnv} env
 * @returns {string | false}
 */
export function frontendEnvDir(command, localEnvDir, env = process.env) {
  if (command === "serve") return localEnvDir;

  if (env.NODE_ENV && env.NODE_ENV !== "production") {
    throw new Error("Frontend builds require NODE_ENV=production.");
  }

  for (const name of publicOrigins) {
    const value = env[name]?.trim();
    if (!value) continue;
    const url = URL.parse(value);
    if (
      !url || url.protocol !== "https:" || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash ||
      /(^|\.)localhost\.?$|^127\.|^0\.0\.0\.0$|^\[(?:::|::1|::ffff:7f[0-9a-f]{2}:[0-9a-f]+)\]$/.test(url.hostname)
    ) {
      throw new Error(`${name} must be a public HTTPS origin for frontend builds.`);
    }
  }

  // Production builds consume explicitly supplied settings and leave root .env files to Vite dev.
  return false;
}
