"use client";

import { useRef } from "react";

/** The menu on narrow screens. It opens without JavaScript; the script closes it after a choice or on Escape. */
export function PhoneMenu({ label, links }: { label: string; links: { href: string; text: string }[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => menu.current?.removeAttribute("open");
  return (
    <details
      ref={menu}
      className="group/menu md:hidden"
      onKeyDown={({ key }) => {
        if (key !== "Escape") return;
        close();
        menu.current?.querySelector("summary")?.focus();
      }}
    >
      <summary className="inline-flex min-h-touch min-w-touch cursor-pointer items-center justify-end gap-2 font-bold">
        {label}
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-2">
          <path d="M3 8h18M3 16h18" className="group-open/menu:hidden" />
          <path d="m5 5 14 14m0-14L5 19" className="hidden group-open/menu:block" />
        </svg>
      </summary>
      <ul className="absolute inset-x-4 top-full z-10 border-2 border-ink bg-panel px-4 sm:inset-x-8">
        {links.map(({ href, text }) => (
          <li key={href} className="border-rule not-first:border-t">
            <a href={href} onClick={close} className="flex min-h-touch items-center">{text}</a>
          </li>
        ))}
      </ul>
    </details>
  );
}
