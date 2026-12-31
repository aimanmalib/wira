/** The send screen of the wallet for one custom token and one amount, for the scripts in this folder. */

export const FAILED = "Failed to fetch your transaction details";

/**
 * `opened` comes from `openWallet`. `capture(page, name)` takes a picture and `onStep(name)` hears what is being done.
 * `units` is the amount as the contract counts it.
 */
export function sendScreen({ context, page, home }, { symbol, amount, units, capture, onStep }) {
  return {
    async addToken(name, contract) {
      onStep(`${name}: add the token`);
      await page.goto(`${home}#/`);
      await page.getByTestId("add-token-btn").click();
      await page.getByTestId("search-asset-input").fill(contract);
      await page.getByTestId("ManageAssetRowButton").first().click();
      await page.getByTestId("ToggleToken__asset-add-remove").waitFor();
      await page.waitForTimeout(500);
      await capture(page, `${name}-add`);
      await page.getByRole("button", { name: "Confirm" }).click();
      await page.getByTestId("ToggleToken__asset-add-remove").waitFor({ state: "hidden" });
    },

    /** Opens the screen for one token, with a destination and the amount. */
    async prepare(name, contract, to) {
      onStep(`${name}: balance`);
      await page.goto(`${home}#/`);
      const price = page.getByTestId(`asset-price-delta-${symbol}:${contract}`);
      await page.getByTestId("account-assets-item").filter({ has: price }).click();
      await page.getByTestId("asset-detail-send-button").click();
      onStep(`${name}: destination`);
      await page.getByTestId("send-to-input").fill(to);
      await page.getByText("Continue").click();
      onStep(`${name}: amount`);
      await page.getByTestId("send-amount-amount-input").fill(amount);
    },

    /** The wallet asks its server to simulate the transfer. This is that request with the amount that was typed, and the answer. */
    async simulation() {
      const answer = await context.waitForEvent("response", {
        predicate: (response) =>
          response.url().endsWith("/simulate-token-transfer") &&
          String(response.request().postDataJSON()?.params?.amount) === String(units),
      });
      const { params } = answer.request().postDataJSON();
      return { asked_to: params.destination, status: answer.status(), answer: answer.ok() ? null : (await answer.json()).message };
    },

    /**
     * As soon as there is a destination, the wallet asks for the fee with an amount of 0, and these contracts refuse 0. Its send
     * settings ask again with the amount that was typed. Saving a memo does that too.
     */
    async askAgain() {
      await page.getByText(FAILED).waitFor();
      await page.getByTestId("send-amount-btn-fee").click();
    },

    /** Closes the send settings, then has the wallet of `payer` sign and send what the screen shows. */
    async sign(name, payer, pool) {
      await page.getByRole("button", { name: "Cancel" }).click();
      await page.getByTestId("send-amount-fee-display").filter({ hasText: /[0-9] XLM/ }).waitFor();
      await page.waitForTimeout(800);
      await capture(page, `${name}-amount`);
      const before = await latestHash(payer);
      await page.getByTestId("send-amount-btn-continue").click();
      onStep(`${name}: review`);
      const submit = page.getByTestId("SubmitAction");
      await submit.waitFor();
      await page.waitForTimeout(800);
      await capture(page, `${name}-review`);
      onStep(`${name}: sign and send`);
      await submit.click();
      let tx = before;
      for (let tries = 0; tx === before && tries < 45; tries++) {
        await page.waitForTimeout(1000);
        tx = await latestHash(payer);
      }
      if (tx === before) throw new Error("no transaction of this account reached the network");
      await page.getByText("Sent!").waitFor();
      await page.waitForTimeout(800);
      await capture(page, `${name}-sent`);
      const answer = await pool.call("getTransaction", (server) => server.getTransaction(tx));
      if (answer.status !== "SUCCESS") throw new Error(`transaction ${tx}: ${answer.status}`);
      return { tx, ledger: answer.ledger };
    },
  };
}

async function latestHash(account) {
  const url = `https://horizon-testnet.stellar.org/accounts/${account}/transactions?order=desc&limit=1`;
  const answer = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!answer.ok) throw new Error(`Horizon answered ${answer.status}`);
  return (await answer.json())._embedded.records[0]?.hash;
}
