import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const repository = fileURLToPath(new URL("../..", import.meta.url));

/** What the answer to "which address should this customer pay?" reads. */
const ADDRESS_FILES = ["../../wira.config.json", "../../atlas/{mainnet,routes}.json", "../../deployments/*.json", "../../fixtures/testnet/*.json"];

/** What a try brings along to mainnet. */
const BUILD_FILES = ["../../fixtures/own-wasm/*.wasm"];

const nextConfig: NextConfig = {
  // Set by the container build only; `next start` wants the default output.
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // The site reads the atlas, the deployments and the measurement engine from the repository around it.
  outputFileTracingRoot: repository,
  // Read while the site runs, so the container has to hold them.
  outputFileTracingIncludes: {
    "/api/address": ADDRESS_FILES,
    "/api/try": BUILD_FILES,
    "/api/try/all": BUILD_FILES,
    "/pay": ADDRESS_FILES,
  },
  turbopack: { root: repository },
  serverExternalPackages: ["@stellar/stellar-sdk"],
  poweredByHeader: false,
  devIndicators: false,
};

export default nextConfig;
