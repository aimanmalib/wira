import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Footer, Header } from "@/components/chrome";
import { pageMetadata } from "@/lib/page-metadata";
import { site, siteUrl } from "@/lib/site";
import { APPLY_CHOICE } from "@/lib/theme";
import { t } from "@/lib/text";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: site.name,
  ...pageMetadata("/", t("meta.title"), t("meta.description")),
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={site.locale} suppressHydrationWarning>
      <head>
        {/* Before the first paint, so that a chosen theme does not flash. It sets data-theme, which React must not question. */}
        <script dangerouslySetInnerHTML={{ __html: APPLY_CHOICE }} />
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
