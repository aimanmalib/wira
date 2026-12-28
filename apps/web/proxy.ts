import { NextResponse } from "next/server";

// `no-transform` keeps a CDN from adding its own analytics script to the HTML. It also stops the CDN from compressing,
// so the reverse proxy at the origin has to do that.
export function proxy() {
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate, no-transform");
  return response;
}

export const config = {
  // Pages only: skips Next internals and every path with a file extension.
  matcher: ["/((?!_next/|.*\\..*).*)"],
};
