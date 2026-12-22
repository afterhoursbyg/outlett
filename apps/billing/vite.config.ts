import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { frontendEnvDir } from "../../scripts/vite-build-env.mjs";

export default defineConfig(({ command }) => ({
  envDir: frontendEnvDir(command, fileURLToPath(new URL("../..", import.meta.url))),
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
}));
