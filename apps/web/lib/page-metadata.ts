import type { Metadata } from "next";
import { atlas, headline } from "./atlas";
import { site } from "./site";

/** Title, canonical address and share card of one page. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  const image = { url: "/og.png", width: 1200, height: 630, alt: headline(atlas).title };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: site.name, title, description, url: path, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
