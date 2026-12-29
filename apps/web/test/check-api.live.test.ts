import { expect, it } from "vitest";
import settings from "../../../wira.config.json" with { type: "json" };
import { GET } from "../app/api/check/route";
import { problems } from "./schemas";

it("a live mainnet answer of the route fits its schema", async () => {
  const [contract] = settings.judge.tokens;
  const response = await GET(new Request(`http://site/api/check?${new URLSearchParams({ token: contract! })}`));
  const answer = await response.json();
  expect(response.status, JSON.stringify(answer)).toBe(200);
  expect(problems("check", answer)).toEqual([]);
  console.log(`ledger ${answer.ledger}, W ${answer.verdict.w}, M ${answer.verdict.m}`);
});
