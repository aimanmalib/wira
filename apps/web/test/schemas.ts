import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";

const load = (name: string) => JSON.parse(readFileSync(new URL(`../../../docs/schema/${name}.schema.json`, import.meta.url), "utf8"));

const schemas = { token: load("token"), check: load("check"), atlas: load("atlas"), address: load("address"), try: load("try") };
const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
for (const schema of Object.values(schemas)) ajv.addSchema(schema);

/** What a schema in docs/schema says against a value; empty when it fits. */
export function problems(name: keyof typeof schemas, value: unknown): string[] {
  const fits = ajv.getSchema(schemas[name].$id)!;
  fits(value);
  return (fits.errors ?? []).map(({ instancePath, message }) => `${instancePath} ${message}`);
}
