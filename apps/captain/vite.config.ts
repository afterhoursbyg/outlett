import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const proxy = {
  "/api": { target: process.env.OUTLETT_API_TARGET ?? "http://localhost:3003" },
};

export default defineConfig({
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  server: { proxy },
  preview: { proxy },
});
