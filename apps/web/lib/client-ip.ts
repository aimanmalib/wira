import { BlockList, isIP } from "node:net";

export type FindClient = (headers: Headers) => string;

/**
 * The address to count requests against.
 *
 * The reverse proxy appends the peer it saw to X-Forwarded-For, so only the last entry can be believed.
 * When that peer is a known CDN edge, the CDN's own header names the visitor. Anybody else could forge it.
 */
export function clientFinder(trustedProxies: string[]): FindClient {
  const trusted = new BlockList();
  for (const range of trustedProxies) {
    const [network, prefix] = range.split("/");
    trusted.addSubnet(network!, Number(prefix), family(network!));
  }
  return (headers) => {
    const peer = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
    if (isIP(peer) === 0) return "unknown";
    const visitor = headers.get("cf-connecting-ip")?.trim() ?? "";
    return bucket(isIP(visitor) !== 0 && trusted.check(peer, family(peer)) ? visitor : peer);
  };
}

function family(address: string): "ipv4" | "ipv6" {
  return isIP(address) === 6 ? "ipv6" : "ipv4";
}

/** One household has a whole /64 of IPv6 addresses, so those share a bucket. */
function bucket(address: string): string {
  if (isIP(address) !== 6) return address;
  const [head = "", tail] = address.toLowerCase().split("::");
  const left = head === "" ? [] : head.split(":");
  const right = tail ? tail.split(":") : [];
  const missing = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array<string>(Math.max(0, missing)).fill("0"), ...right];
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}
