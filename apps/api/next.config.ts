import path from "node:path";
import { config } from "dotenv";
import type { NextConfig } from "next";

config({ path: [path.resolve("../../.env.local"), path.resolve("../../.env")], quiet: true });

const nextConfig: NextConfig = {
  turbopack: { root: path.resolve("../..") },
  outputFileTracingRoot: path.resolve("../.."),

};

export default nextConfig;
