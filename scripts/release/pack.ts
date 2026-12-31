/**
 * `npm run pack:cli`: writes `dist/wira-<version>.tgz`, which runs without a clone:
 *   npm exec --allow-remote=root --package=<URL of the file> -- wira check <token contract>
 * It then runs that file from an empty folder in this way, without the npm registry. With `--live` it also measures a token on mainnet and tries a payment in it.
 */
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { stagePackage } from "./package.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const { judge } = JSON.parse(readFileSync(join(root, "wira.config.json"), "utf8")) as { judge: { tokens: string[] } };
const { receiver } = JSON.parse(readFileSync(join(root, "deployments/testnet.json"), "utf8")) as { receiver: { contract: string } };

const work = mkdtempSync(join(tmpdir(), "wira-pack-"));
try {
  const stage = join(work, "package");
  mkdirSync(stage);
  stagePackage(root, stage);
  execFileSync("npm", ["pack", "--ignore-scripts", "--pack-destination", join(root, "dist")], { cwd: stage, stdio: "ignore" });
  const { name, version } = JSON.parse(readFileSync(join(stage, "package.json"), "utf8")) as { name: string; version: string };
  const filename = `${name}-${version}.tgz`;
  const packed = readFileSync(join(root, "dist", filename));

  const empty = join(work, "empty");
  mkdirSync(empty);
  // A cache of its own: npm keeps an installed package by its address, and would run the one of an earlier build.
  // The registry is an address where nothing listens, so a package that is missing from the file is an error.
  const env = { ...process.env, npm_config_cache: join(work, "cache"), npm_config_registry: "http://127.0.0.1:9/", npm_config_fetch_retries: "0", npm_config_update_notifier: "false" };
  // From a URL, as a reader gets it: npm 12 refuses one without the option, and earlier versions ignore the option.
  const server = createServer((_request, response) => response.end(packed)).listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/${filename}`;
  const installed = await run("npm", ["exec", "--yes", "--allow-remote=root", `--package=${url}`, "--", "wira", "verify", "--offline"], empty, env)
    .finally(() => server.close());
  // The others use what the first one installed, at the same time.
  const [command] = globSync("cache/_npx/*/node_modules/.bin/wira", { cwd: work });
  if (command === undefined) throw new Error("npm installed no wira command");
  const others = [
    ["address", "--token", judge.tokens[0]!, "--to", receiver.contract, "--id", "42"],
    ...(process.argv.includes("--live") ? ["check", "try"].map((action) => [action, judge.tokens[0]!]) : []),
  ];
  const answers = await Promise.all(others.map((args) => run(join(work, command), args, empty, env)));
  console.log([installed, ...answers].join("\n"));
  console.log(`dist/${filename}: ${Math.round(packed.length / 1000)} kB, sha256 ${createHash("sha256").update(packed).digest("hex")}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

/** What a command prints, under the command itself. An exit code other than 0 is an error. */
async function run(program: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<string> {
  const { stdout } = await promisify(execFile)(program, args, { cwd, env });
  return `$ ${basename(program)} ${args.join(" ")}\n${stdout}`;
}
