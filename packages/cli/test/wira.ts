import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Runs the built command, so `npm run build` has to come first (scripts/gate.sh does that).
const main = fileURLToPath(new URL("../dist/main.js", import.meta.url));

export const wira = (...args: string[]) => spawnSync(process.execPath, [main, ...args], { encoding: "utf8" });
