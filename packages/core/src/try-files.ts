import { readFileSync } from "node:fs";
import type { TryBuilds } from "./try-token.js";

/** The builds of this repository that a try brings along. `root` is the folder of the repository. */
export function loadTryBuilds(root: string): TryBuilds {
  const build = (name: keyof TryBuilds) => readFileSync(`${root}/fixtures/own-wasm/${name}.wasm`);
  return { deposit: build("deposit"), deposit_factory: build("deposit_factory"), twin: build("twin"), twin_factory: build("twin_factory") };
}
