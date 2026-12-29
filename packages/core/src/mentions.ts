import { ConfigError } from "./config.js";

/** The part `mentions` of `wira.config.json`. */
export interface MentionsConfig {
  /** GitHub's repository search, for programs and for people. */
  api: string;
  web: string;
  /** Only repositories created on this day or later: YYYY-MM-DD. */
  since: string;
  /** Each search looks for this term and `with` in a README. */
  terms: string[];
  with: string;
  /** Requests for one search before giving up. */
  attempts: number;
  /** Pause between two requests. GitHub allows ten searches a minute without a key, shared by everyone at one IP address. */
  pauseMs: number;
  /** Longest wait for GitHub to allow more searches. */
  resetMs: number;
  timeoutMs: number;
}

export interface MentionSearch {
  term: string;
  query: string;
  /** The same search on github.com. */
  url: string;
  total_count: number;
}

/** The file `atlas/github-mentions.json`. */
export interface Mentions {
  schema: 1;
  generated_at: string;
  since: string;
  with: string;
  searches: MentionSearch[];
}

export interface MentionsOptions {
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
}

export function readMentionsConfig(json: unknown): MentionsConfig {
  const config = (json as { mentions?: MentionsConfig }).mentions;
  if (!config) throw new ConfigError("mentions is missing");
  for (const key of ["attempts", "pauseMs", "resetMs", "timeoutMs"] as const) {
    if (!Number.isInteger(config[key]) || config[key] < 1) throw new ConfigError(`mentions.${key} must be an integer of at least 1`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(config.since)) throw new ConfigError("mentions.since must be a date, YYYY-MM-DD");
  if (!Array.isArray(config.terms) || config.terms.length === 0) throw new ConfigError("mentions.terms is empty");
  return config;
}

/** Asks GitHub how many public repositories name each term in their README. Needs no key. */
export async function measureMentions(config: MentionsConfig, options: MentionsOptions = {}): Promise<Mentions> {
  const { fetch: request = fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = options;
  const searches: MentionSearch[] = [];
  let pause = 0;
  for (const term of config.terms) {
    const query = `"${term}" ${config.with} in:readme created:>=${config.since}`;
    let total: number | undefined;
    let reason = "";
    for (let attempt = 0; total === undefined && attempt < config.attempts; attempt++) {
      if (pause > 0) await wait(pause);
      pause = config.pauseMs;
      const response = await request(`${config.api}?${new URLSearchParams({ q: query, per_page: "1" })}`, {
        headers: { Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(config.timeoutMs),
      });
      if (!response.ok) {
        reason = `HTTP ${response.status}`;
        const reset = Number(response.headers.get("x-ratelimit-reset")) * 1000 - Date.now();
        if (response.headers.get("x-ratelimit-remaining") === "0") pause = Math.min(Math.max(reset + 1000, pause), config.resetMs);
        continue;
      }
      const answer = (await response.json()) as { total_count: number; incomplete_results: boolean };
      // GitHub stops a slow search early and reports the part it reached. That is not the count.
      if (answer.incomplete_results !== false || !Number.isInteger(answer.total_count)) reason = "the search was incomplete";
      else total = answer.total_count;
    }
    if (total === undefined) throw new Error(`GitHub gave no count for ${query}: ${reason}`);
    searches.push({ term, query, url: `${config.web}?${new URLSearchParams({ q: query, type: "repositories" })}`, total_count: total });
  }
  return { schema: 1, generated_at: new Date().toISOString(), since: config.since, with: config.with, searches };
}
