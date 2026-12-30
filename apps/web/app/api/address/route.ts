import { loadAddressSources } from "@wira/core/address-files";
import { addressHandler } from "@/lib/address-handler";

export const dynamic = "force-dynamic";

/** The site runs from `apps/web`. The container holds the files that `next.config.ts` names for this route. */
export const GET = addressHandler(loadAddressSources(`${/* turbopackIgnore: true */ process.cwd()}/../..`));
