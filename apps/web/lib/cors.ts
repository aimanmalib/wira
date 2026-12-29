/** Lets a page on any site read the answer. No cookie or key is involved, so there is nothing to protect. */
export const ANY_ORIGIN = {
  "Access-Control-Allow-Origin": "*",
  // A script on another site sees only a few headers unless they are named here.
  "Access-Control-Expose-Headers": "Retry-After",
};
