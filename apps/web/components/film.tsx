"use client";

import { useEffect, useRef, useState } from "react";

const FRAME = "aspect-video w-full";
/** How much of the preview must be on the screen before it moves. */
const IN_VIEW = 0.6;

interface Props {
  id: string;
  /** Address of the player, without the id. */
  player: string;
  play: string;
  title: string;
}

/**
 * A few silent seconds of the film, played once when they come into view. Pressing them loads the player with the whole
 * film. Until then nothing is asked of another site.
 */
export function Film({ id, player, play, title }: Props) {
  const [open, setOpen] = useState(false);
  const preview = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = preview.current;
    if (!video || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        // A phone that saves power may refuse. The first picture stays then.
        video.play().catch(() => {});
      },
      { threshold: IN_VIEW },
    );
    seen.observe(video);
    return () => seen.disconnect();
  }, []);

  if (open) {
    return (
      <iframe
        ref={(frame) => frame?.focus()}
        src={`${player}${id}?${new URLSearchParams({ autoplay: "1", rel: "0" })}`}
        title={title}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className={`${FRAME} border-2 border-ink bg-ink`}
      />
    );
  }
  return (
    <button type="button" onClick={() => setOpen(true)} className="group/film block w-full cursor-pointer self-start border-2 border-ink text-left">
      <video ref={preview} muted playsInline preload="none" poster={`/film/${id}.webp`} aria-hidden="true" className={`${FRAME} bg-panel`}>
        <source src={`/film/${id}.webm`} type="video/webm" />
        <source src={`/film/${id}.mp4`} type="video/mp4" />
      </video>
      <span className="flex min-h-12 items-center gap-3 border-t-2 border-ink bg-panel px-4 py-2 text-note font-bold group-hover/film:bg-page">
        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0 fill-current">
          <path d="M3 1.5v13l11-6.5z" />
        </svg>
        {play}
      </span>
    </button>
  );
}
