import { existsSync, readFileSync, readdirSync } from "node:fs";
import type { AddressNetwork, AddressSources, NetworkDeployment } from "./address-answer.js";
import { readConfig } from "./config.js";
import { isMeasurementFile, type SavedMeasurement } from "./evidence.js";
import type { Routes } from "./routes.js";
import type { Atlas } from "./stats.js";

const ATLAS = "atlas/mainnet.json";
const ROUTES = "atlas/routes.json";

/** What the files of this repository say about each network of the configuration. `root` is the folder of the repository. */
export function loadAddressSources(root: string): AddressSources {
  const read = <T>(file: string) => JSON.parse(readFileSync(`${root}/${file}`, "utf8")) as T;
  const config = readConfig(read("wira.config.json"));
  const atlas = read<Atlas>(ATLAS);
  const routes = read<Routes>(ROUTES);

  const measured = (network: string): AddressNetwork["measured"] => {
    if (network === atlas.network) return atlas.tokens.map((record) => ({ record, file: ATLAS }));
    const folder = `fixtures/${network}`;
    if (!existsSync(`${root}/${folder}`)) return [];
    const files = readdirSync(`${root}/${folder}`).filter(isMeasurementFile).map((name) => `${folder}/${name}`);
    return files.map((file) => ({ record: read<SavedMeasurement>(file).record, file }));
  };
  const deployed = (network: string, file: string): NetworkDeployment | null => {
    if (!existsSync(`${root}/${file}`)) return null;
    const deployment = read<NetworkDeployment>(file);
    if (deployment.network !== network) throw new Error(`${file} is about ${deployment.network}`);
    return deployment;
  };

  return new Map(Object.entries(config.networks).map(([network, { passphrase }]) => {
    const deploymentFile = `deployments/${network}.json`;
    return [network, {
      passphrase,
      deployment: deployed(network, deploymentFile),
      deploymentFile,
      routes: routes.network === network ? routes : null,
      routesFile: ROUTES,
      builds: routes.wasm,
      measured: measured(network),
    }];
  }));
}
