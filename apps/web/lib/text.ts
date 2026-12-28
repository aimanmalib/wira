import en from "../messages/en.json" with { type: "json" };
import site from "../site.config.json" with { type: "json" };

export type Values = Record<string, string | number>;

/** Text by dotted key, with `{name}` placeholders filled. An unknown key is a programming mistake. */
export function createText(messages: unknown) {
  return (key: string, values: Values = {}): string => {
    let node = messages;
    for (const part of key.split(".")) node = (node as Record<string, unknown> | undefined)?.[part];
    if (typeof node !== "string") throw new Error(`No text for "${key}"`);
    return node.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = values[name] ?? (name === "name" ? site.name : undefined);
      if (value === undefined) throw new Error(`Text "${key}" needs a value for "${name}"`);
      return typeof value === "number" ? value.toLocaleString("en-US") : value;
    });
  };
}

/** Every sentence on the site. A second language is a second file with the same keys. */
export const t = createText(en);
