import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const repository = fileURLToPath(new URL("../..", import.meta.url));

const nextConfig: NextConfig = {
  // Set by the container build only; `next start` wants the default output.
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // The site reads the atlas, the deployments and the measurement engine from the repository around it.
  outputFileTracingRoot: repository,
  turbopack: { root: repository },
  serverExternalPackages: ["@stellar/stellar-sdk"],
  poweredByHeader: false,
  devIndicators: false,
};

export default nextConfig;
