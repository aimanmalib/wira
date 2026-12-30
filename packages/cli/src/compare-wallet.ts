/**
 * `npm run compare:wallet`: what the rule of the wallet says about each custom token, next to what the token does.
 * `-- --save` writes `docs/wallets.md` and the section of the README. Neither asks the network.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { printable, VERDICT_LABELS } from "@wira/core";
import { repoPath } from "./files.js";
import { loadWallet } from "./wallet-files.js";
import { placeWalletNote, WALLET_GUIDE, walletNote } from "./wallet-text.js";

const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--save")) {
  console.error("Usage: npm run compare:wallet [-- --save]");
  process.exit(2);
}
const { wallet, compared, report, run } = loadWallet();
console.log(`${"Token".padEnd(14)}${`${wallet.name} ${wallet.version}`.padEnd(22)}Token, measured`);
for (const { symbol, offered, m, agrees } of compared.rows) {
  const rule = offered ? "offers an id" : "does not offer it";
  const mark = agrees === false ? "  <- differs" : agrees === null ? "  (not confirmed)" : "";
  console.log(`${printable(symbol ?? "?").padEnd(14)}${rule.padEnd(22)}${VERDICT_LABELS[m]}${mark}`);
}
const { tokens, offered, offeredAndDropped, notOfferedButNamed, differ, acceptsW, namesW } = compared;
console.log(`
${offered} of the ${tokens} have a parameter named ${wallet.parameter}; ${offeredAndDropped} of those ${offered} drop the id
${notOfferedButNamed} without that name keep the id
${differ} of the ${tokens} differ from the rule
W addresses are blocked for each custom token; in simulations ${acceptsW} of the ${tokens} accept one and ${namesW} keep the id`);
if (args.includes("--save")) {
  const readme = repoPath("README.md");
  writeFileSync(repoPath(WALLET_GUIDE), `${report}\n`);
  writeFileSync(readme, placeWalletNote(readFileSync(readme, "utf8"), walletNote(compared, wallet, run)));
}
