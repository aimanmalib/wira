/** Points down, and up when what it belongs to is open. */
export function FoldChevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`mr-1 size-4 shrink-0 fill-none stroke-ink stroke-2 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
    >
      <path d="m3 6 5 5 5-5" />
    </svg>
  );
}
