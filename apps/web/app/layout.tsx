import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Footer, Header } from "@/components/chrome";
import { atlas, headline } from "@/lib/atlas";
import { site, siteUrl } from "@/lib/site";
import { t } from "@/lib/text";

const title = t("meta.title");
const description = t("meta.description");
const image = { url: "/og.png", width: 1200, height: 630, alt: headline(atlas).title };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  applicationName: site.name,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: site.name, title, description, url: "/", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={site.locale}>
      <head>
        <link rel="preload" href="/fonts/b612-latin-700.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/b612-latin-400.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:bg-ink focus:px-4 focus:py-3 focus:text-panel"
        >
          {t("nav.skip")}
        </a>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  );
}
