import { RpcPool, readConfig } from "@wira/core";
import settings from "../../../wira.config.json" with { type: "json" };

export const config = readConfig(settings);

/** One pool for each network: its limit on parallel requests then covers all visitors together. */
export const pools = new Map(
  Object.entries(config.networks).map(([name, { rpc }]) => [
    name,
    new RpcPool(rpc, config.rpc, {
      onFailure: ({ host, method, message }) => console.error(`rpc: ${host} ${method}: ${message}`),
    }),
  ]),
);
