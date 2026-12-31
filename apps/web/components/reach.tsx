import { reach, routes } from "@/lib/answers";
import { t } from "@/lib/text";
import { Sign } from "./sign";

/** The result in two rows of the same tokens: each sign is one token, with the yellow id where the payment names its customer. */
export function Reach() {
  const { total, today, withWira } = reach(routes);
  return (
    <dl className="grid gap-x-14 gap-y-5 lg:grid-cols-2" data-testid="reach">
      <Row name="today" count={today} total={total} />
      <Row name="withWira" count={withWira} total={total} />
    </dl>
  );
}

function Row({ name, count, total }: { name: "today" | "withWira"; count: number; total: number }) {
  return (
    <div data-reach={name}>
      <dt className="flex items-baseline gap-x-3">
        <b className="tabular text-figure">{count}</b>
        <span className="text-lead font-bold">{t(`reach.${name}`, { total })}</span>
      </dt>
      <dd>
        <p aria-hidden="true" className="mt-2 flex flex-wrap gap-0.75 md:gap-1">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={i < count ? "text-yes" : "text-field"}>
              <Sign verdict={i < count ? "tags_id" : "plain"} className="size-3.75 md:size-4.5" />
            </span>
          ))}
        </p>
        <p className="mt-1.5 text-note text-muted">{t(`reach.${name}Note`)}</p>
      </dd>
    </div>
  );
}
