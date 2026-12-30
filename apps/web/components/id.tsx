import { splitMuxed } from "@/lib/address";

/** Yellow marks the id, and only the id, wherever it appears on the page. */
export function Id({ children }: { children: string }) {
  return <mark className="bg-id px-1 font-mono text-on-id">{children}</mark>;
}

/** An M or W address with the characters marked that hold the id. */
export function MuxedAddress({ children }: { children: string }) {
  const { before, id, after } = splitMuxed(children);
  return <>{before}<mark className="bg-id text-on-id">{id}</mark>{after}</>;
}
