import site from "../site.config.json" with { type: "json" };

export { site };

/** Public address. SITE_URL replaces it in a preview. */
export const siteUrl = (process.env.SITE_URL ?? site.url).replace(/\/$/, "");

export function repositoryFile(path: string): string {
  return `${site.repo}/blob/main/${path}`;
}

export function explorerUrl(network: "public" | "testnet", kind: "contract" | "tx", id: string): string {
  return `${site.explorer}/${network}/${kind}/${id}`;
}
