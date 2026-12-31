import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/share-card", "/api/check", "/api/try"] }], sitemap: `${siteUrl}/sitemap.xml` };
}
