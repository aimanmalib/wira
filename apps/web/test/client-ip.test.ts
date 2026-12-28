import { describe, expect, it } from "vitest";
import { clientFinder } from "../lib/client-ip";

const find = clientFinder(["198.51.100.0/24", "2001:db8:cd::/48"]);
const client = (headers: Record<string, string>) => find(new Headers(headers));

describe("clientFinder", () => {
  it("believes the visitor header behind the CDN", () => {
    expect(client({ "x-forwarded-for": "198.51.100.7", "cf-connecting-ip": "203.0.113.9" })).toBe("203.0.113.9");
    expect(client({ "x-forwarded-for": "2001:db8:cd::1", "cf-connecting-ip": "203.0.113.9" })).toBe("203.0.113.9");
  });

  it("ignores the visitor header from anybody else", () => {
    expect(client({ "x-forwarded-for": "192.0.2.4", "cf-connecting-ip": "203.0.113.9" })).toBe("192.0.2.4");
  });

  it("uses the entry the proxy added, not one the visitor sent", () => {
    expect(client({ "x-forwarded-for": "198.51.100.7, 192.0.2.4", "cf-connecting-ip": "203.0.113.9" })).toBe("192.0.2.4");
  });

  it("puts one IPv6 network in one bucket, however it is written", () => {
    const buckets = ["2001:db8:1:2::1", "2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd", "2001:DB8:1:2:0::9"].map((ip) =>
      client({ "x-forwarded-for": ip }),
    );
    expect(new Set(buckets)).toEqual(new Set(["2001:db8:1:2"]));
    expect(client({ "x-forwarded-for": "2001:db8:1:3::1" })).not.toBe(buckets[0]);
    expect(client({ "x-forwarded-for": "2001:db8::1" })).toBe("2001:db8:0:0");
  });

  it("shares one bucket when no address is known", () => {
    expect(client({})).toBe("unknown");
    expect(client({ "x-forwarded-for": "nonsense", "cf-connecting-ip": "203.0.113.9" })).toBe("unknown");
  });
});
