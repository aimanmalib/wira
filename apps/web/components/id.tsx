/** Yellow marks the id, and only the id, wherever it appears on the page. */
export function Id({ children }: { children: string }) {
  return <mark className="bg-id px-1 font-mono text-on-id">{children}</mark>;
}
