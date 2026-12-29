import type { Metadata } from "next";
import { Mark } from "@/components/chrome";
import { VerdictLabel } from "@/components/verdict";
import { atlas, headline } from "@/lib/atlas";
import { site } from "@/lib/site";

export const metadata: Metadata = { robots: { index: false } };

/** `npm run og` photographs these two boxes for public/og.png and app/apple-icon.png. */
export default function ShareCard() {
  const { title, split } = headline(atlas);
  return (
    <main className="grid gap-8 p-8">
      <div data-og="card" className="flex aspect-[1200/630] w-300 flex-col justify-between bg-page p-16">
        <p className="flex items-center gap-4 text-title font-bold"><Mark className="size-14" />{site.name}</p>
        <div className="origin-bottom-left scale-110">
          <p className="max-w-240 text-title font-bold text-balance">{title}</p>
          <p className="mt-6 text-lead">{split}</p>
        </div>
        <p className="flex gap-10 border-t-2 border-ink pt-6 text-lead">
          <VerdictLabel verdict="tags_id" />
          <VerdictLabel verdict="rejects" />
        </p>
      </div>
      <div data-og="icon" className="grid size-45 place-items-center bg-page"><Mark className="size-32" /></div>
    </main>
  );
}
