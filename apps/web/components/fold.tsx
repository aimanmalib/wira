"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { FoldChevron } from "./fold-chevron";

interface Props {
  title: string;
  /** The level of the title, and its size. */
  as?: "h2" | "h3";
  size?: string;
  /** An id for the title, for the section that it names. */
  titleId?: string;
  /** On a wide screen the title is shown above the content. Without this, only a phone has the title. */
  wideTitle?: boolean;
  /** A link to the page with this parameter opens it as well. */
  openFor?: string;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * Content that a phone folds under its title and a wide screen always shows. A link to it opens it.
 * Without JavaScript nothing is folded (see `phone-folded`).
 */
export function Fold({ title, as: Title = "h3", size = "text-body", titleId, wideTitle = false, openFor, className = "", bodyClassName = "", children }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const body = useId();

  useEffect(() => {
    const show = (hash: string) => {
      const target = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
      // The target is in here, or it is a part of the page that holds nothing else.
      const whole = target?.childElementCount === 1 && target.firstElementChild === root.current;
      if (!target || !(whole || root.current?.contains(target))) return;
      setOpen(true);
      // While it was folded the browser had nothing to scroll to.
      requestAnimationFrame(() => target.scrollIntoView());
    };
    const follow = () => show(window.location.hash);
    // A link to the address that is already open changes no hash, so clicks are read as well.
    const click = ({ target }: MouseEvent) => {
      const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href*='#']") : null;
      if (link && link.pathname === window.location.pathname) show(link.hash);
    };
    if (openFor && new URLSearchParams(window.location.search).has(openFor)) setOpen(true);
    follow();
    window.addEventListener("hashchange", follow);
    document.addEventListener("click", click);
    return () => {
      window.removeEventListener("hashchange", follow);
      document.removeEventListener("click", click);
    };
  }, [openFor]);

  return (
    <div ref={root} data-fold={open ? "open" : "closed"} className={className}>
      <Title id={titleId} className={`${size} ${wideTitle ? "" : "md:hidden"}`}>
        {wideTitle && <span className="max-md:hidden">{title}</span>}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={body}
          onClick={() => setOpen(!open)}
          className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 border-y border-rule py-2 text-left font-bold md:hidden"
        >
          {title}
          <FoldChevron open={open} />
        </button>
      </Title>
      <div id={body} className={`${open ? "max-md:pt-5 max-md:pb-2" : "phone-folded"} ${bodyClassName}`}>{children}</div>
    </div>
  );
}
