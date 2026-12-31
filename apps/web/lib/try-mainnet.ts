import { loadTryBuilds } from "@wira/core/try-files";
import { atlas } from "./atlas";
import { config, pools } from "./rpc-pools";
import { tryWith } from "./try-answer";

/** The site runs from `apps/web`. The container holds the builds that `next.config.ts` names for the routes under `/api/try`. */
const builds = loadTryBuilds(`${/* turbopackIgnore: true */ process.cwd()}/../..`);

/** Pays one unit of a token to one customer number, with the builds of this repository. */
export const tryOnMainnet = tryWith({ pool: pools.get(atlas.network)!, config, network: atlas.network, builds, records: atlas.tokens });
