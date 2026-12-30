import type { Atlas } from "@wira/core";
import { encodeMuxed } from "@wira/core";
import { splitMuxed } from "@/lib/address";
import { t } from "@/lib/text";
import { Id } from "./id";

/** A real W address taken apart, with the characters that hold the id marked. */
export function Anatomy({ probe }: { probe: Atlas["probe"] }) {
  const { before, id, after } = splitMuxed(encodeMuxed(probe.contract, probe.id));
  return (
    <figure className="border-y border-ink py-6 md:py-7">
      <figcaption className="text-body font-bold">{t("anatomy.title")}</figcaption>
      <dl className="mt-4 grid gap-x-12 gap-y-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <div>
          <dt className="text-small text-muted">{t("anatomy.base")}</dt>
          <dd className="mt-1 font-mono text-note break-all">{probe.contract}</dd>
        </div>
        <div>
          <dt className="text-small text-muted">{t("anatomy.id")}</dt>
          <dd className="mt-1 text-note"><Id>{probe.id}</Id></dd>
        </div>
        <div className="md:col-span-2">
          <dt className="text-small text-muted">{t("anatomy.result")}</dt>
          <dd className="mt-1 font-mono text-body break-all lg:text-lead">
            {before}<mark className="bg-id text-on-id">{id}</mark>{after}
          </dd>
        </div>
      </dl>
      <p className="mt-4 max-w-measure text-note text-muted">{t("anatomy.account")}</p>
    </figure>
  );
}
