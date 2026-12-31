import settings from "../../../wira.config.json" with { type: "json" };
import { clientFinder } from "./client-ip";
import { demoRunHandler } from "./demo-run-handler";
import { DemoRunService } from "./demo-run-service";
import { config, pools } from "./rpc-pools";

const SHARED = Symbol.for("wira.demo-runs");
const shared = globalThis as { [SHARED]?: DemoRunService };

/** The one service of this process. Each route is a bundle with its own copy of this module, so it is kept outside of them. */
export const demoRuns = (shared[SHARED] ??= new DemoRunService(config.routerDemo));

/** What each demo needs to reach testnet. */
export const testnet = { pool: pools.get("testnet")!, passphrase: config.networks["testnet"]!.passphrase };

/** The POST handler of one demo. The switch and the limits are the same for all of them. */
export function demoRoute<Step>(demo: (signal: AbortSignal, id?: bigint) => AsyncGenerator<Step, void, undefined>, takesId = false) {
  return demoRunHandler({
    demo,
    takesId,
    service: demoRuns,
    enabled: config.routerDemo.enabled,
    findClient: clientFinder(settings.web.trustedProxies),
  });
}
