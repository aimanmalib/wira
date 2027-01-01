/** `npm run docs:contracts`: writes `docs/contracts.md` from the builds, the source and the recorded calls. No network. */
import { writeFileSync } from "node:fs";
import { loadReference } from "./contract-files.js";
import { CONTRACTS_GUIDE } from "./contract-reference.js";
import { repoPath } from "./files.js";

writeFileSync(repoPath(CONTRACTS_GUIDE), loadReference());
