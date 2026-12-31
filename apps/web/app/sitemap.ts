import type { MetadataRoute } from "next";
import { atlas } from "@/lib/atlas";
import { siteUrl } from "@/lib/site";
import { tokenPath } from "@/lib/token-name";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/pay", "/fix", "/api", ...atlas.tokens.map(({ contract }) => tokenPath(contract))];
  return paths.map((path) => ({ url: `${siteUrl}${path}` }));
}
