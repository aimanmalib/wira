import { readFileSync } from "node:fs";
import { auditRoutes, type Atlas, type Routes } from "@wira/core";
import { loadAtlas } from "./atlas-files.js";
import { repoPath } from "./files.js";
import { routesReport } from "./routes-text.js";

export const ROUTES_FILE = "atlas/routes.json";

/** The saved test of the contracts on mainnet tokens, what in it does not fit this repository, and its text. */
export function loadRoutes(atlas: Atlas = loadAtlas(), routes = JSON.parse(readFileSync(repoPath(ROUTES_FILE), "utf8")) as Routes) {
  const sums = readFileSync(repoPath("fixtures/own-wasm/SHA256SUMS"), "utf8");
  return { routes, problems: auditRoutes(routes, atlas, sums), report: routesReport(routes) };
}
