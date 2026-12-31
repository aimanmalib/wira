/**
 * The two fonts of the first screen, for the pages that are built ahead. A page that is made on request leaves this out:
 * with it, such a page stops before its load event after a few visits in the WebKit of the tests.
 */
export function FontPreload() {
  return (
    <>
      <link rel="preload" href="/fonts/b612-latin-700.woff2" as="font" type="font/woff2" crossOrigin="" />
      <link rel="preload" href="/fonts/b612-latin-400.woff2" as="font" type="font/woff2" crossOrigin="" />
    </>
  );
}
