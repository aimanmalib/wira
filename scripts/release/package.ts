/** Puts the command, the packages it uses and the measurements into one package that runs without a clone. */
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

/** Data that the command reads, at the same paths as in the repository. */
const DATA = ["wira.config.json", "atlas", "fixtures", "deployments", "LICENSE", "NOTICE"];
/** For the film only. */
const SNAPSHOTS = "atlas/snapshots";
/** Builds of the Stellar SDK for browsers, for CommonJS and for another HTTP client. The command loads `lib/esm`. */
const UNUSED = ["dist", "lib/cjs", "lib/axios"].map((folder) => `node_modules/@stellar/stellar-sdk/${folder}`);
/** Types and source maps. */
const FOR_EDITORS = /\.(map|[cm]?ts|flow)$/;

interface Manifest {
  name: string;
  version: string;
  description: string;
  license: string;
  engines: Record<string, string>;
  bin: Record<string, string>;
  dependencies: Record<string, string>;
  overrides: Record<string, Record<string, string>>;
}
export type LockedPackages = Record<string, { dependencies?: Record<string, string>; optionalDependencies?: Record<string, string> }>;

const readJson = <T>(file: string) => JSON.parse(readFileSync(file, "utf8")) as T;
const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** Copies the built files of the repository at `root` to the empty folder `stage`, ready for `npm pack`. */
export function stagePackage(root: string, stage: string): void {
  const project = readJson<Manifest>(join(root, "package.json"));
  const cli = readJson<Manifest>(join(root, "packages/cli/package.json"));
  const core = readJson<Manifest>(join(root, "packages/core/package.json"));
  const { packages } = readJson<{ packages: LockedPackages }>(join(root, "package-lock.json"));
  if (!existsSync(join(root, "packages/cli/dist/main.js"))) throw new Error("Not built yet. Run: npm run build");

  for (const path of DATA) copy(root, stage, path, (file) => file !== SNAPSHOTS);
  copy(join(root, "scripts/release"), stage, "README.md");
  // The command finds its data three folders above its own files, so it keeps its place.
  copyWorkspace(join(root, "packages/cli"), join(stage, "packages/cli"));
  copy(join(root, "packages/cli"), join(stage, "packages/cli"), "bin");
  copyWorkspace(join(root, "packages/core"), join(stage, "node_modules", core.name));
  for (const path of lockedPaths(packages, Object.keys(core.dependencies))) {
    copy(root, stage, path, (file) => file === path || !(FOR_EDITORS.test(file) || UNUSED.includes(file) || file === `${path}/node_modules`));
  }
  // npm ignores the `overrides` of a package that somebody installs, and would bring back the version they replace.
  for (const [name, versions] of Object.entries(project.overrides)) {
    const file = join(stage, "node_modules", name, "package.json");
    if (!existsSync(file)) continue;
    const manifest = readJson<Manifest>(file);
    writeJson(file, { ...manifest, dependencies: { ...manifest.dependencies, ...versions } });
  }

  const dependencies = { ...core.dependencies, [core.name]: core.version };
  writeJson(join(stage, "package.json"), {
    name: project.name,
    version: project.version,
    private: true,
    description: project.description,
    license: project.license,
    type: "module",
    engines: project.engines,
    bin: Object.fromEntries(Object.entries(cli.bin).map(([name, file]) => [name, join("packages/cli", file)])),
    dependencies,
    bundleDependencies: Object.keys(dependencies),
  });
}

/** Copies `path`, a file or a folder, without what `wanted` refuses. It is asked with paths from `from`. */
function copy(from: string, to: string, path: string, wanted: (file: string) => boolean = () => true): void {
  cpSync(join(from, path), join(to, path), { recursive: true, filter: (file) => wanted(relative(from, file)) });
}

/** The manifest and the built JavaScript. */
function copyWorkspace(from: string, to: string): void {
  copy(from, to, "package.json");
  copy(from, to, "dist", (file) => file === "dist" || file.endsWith(".js"));
}

/** The folders of the packages that `names` lead to, at the versions that `package-lock.json` fixes. */
export function lockedPaths(packages: LockedPackages, names: string[]): string[] {
  const found = new Set<string>();
  const visit = (name: string, from: string) => {
    const path = resolve(packages, name, from);
    if (path === undefined) throw new Error(`package-lock.json has no ${name}`);
    if (found.has(path)) return;
    found.add(path);
    const { dependencies, optionalDependencies } = packages[path]!;
    for (const next of Object.keys({ ...dependencies, ...optionalDependencies })) visit(next, path);
  };
  for (const name of names) visit(name, "");
  return [...found].sort();
}

/** Where Node finds `name` from the package at `from`: in the nearest `node_modules` above it. */
function resolve(packages: LockedPackages, name: string, from: string): string | undefined {
  for (let folder = from; ; folder = folder.slice(0, Math.max(0, folder.lastIndexOf("/node_modules/")))) {
    const path = folder === "" ? `node_modules/${name}` : `${folder}/node_modules/${name}`;
    if (packages[path]) return path;
    if (folder === "") return undefined;
  }
}
