/** `npm run routes`: writes `docs/routes.md` from `atlas/routes.json`. Does not ask the network. */
import { writeFileSync } from "node:fs";
import { repoPath } from "./files.js";
import { loadRoutes } from "./routes-files.js";
import { ROUTES_GUIDE } from "./routes-text.js";

const { problems, report, routes } = loadRoutes();
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  process.exitCode = 1;
} else {
  writeFileSync(repoPath(ROUTES_GUIDE), `${report}\n`);
  console.log(`${ROUTES_GUIDE}: ${routes.tokens.length} tokens, ledger ${routes.ledger}`);
}
