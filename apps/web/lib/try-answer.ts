import { tryPayment, type RouteOutcome, type RpcPool, type TokenRecord, type TryBuilds, type WiraConfig } from "@wira/core";

/** One unit of a token paid on mainnet as it is now, in a simulation, with the builds of this repository. */
export interface TryAnswer {
  network: string;
  token: string;
  /** Null for a token that is not in the atlas. */
  symbol: string | null;
  id: string;
  ledger: number;
  /** The token as it is: paid at a plain address, and at one with the number inside. */
  today: { plain: RouteOutcome; muxed: RouteOutcome };
  /** The same token paid at the address of one customer, and through its twin. */
  with_wira: { deposit: RouteOutcome; twin: RouteOutcome };
  /** Who would have to sign besides the account that pays the fee. Never an address: some exist in the simulation alone. */
  signed_by: "payer" | "nobody" | "others";
  seconds: number;
}

/** Nobody was found who holds the token, so nobody can pay it. */
export class NoHolderError extends Error {
  override readonly name = "NoHolderError";
}

interface Sources {
  pool: RpcPool;
  config: WiraConfig;
  network: string;
  builds: TryBuilds;
  /** The rows of the atlas. */
  records: TokenRecord[];
  now?: () => number;
}

/** Tries a token for one customer number. The order of the two is the one of `CheckService`. */
export function tryWith({ pool, config, network, builds, records, now = Date.now }: Sources) {
  return async (id: string, token: string): Promise<TryAnswer> => {
    const started = now();
    const record = records.find(({ contract }) => contract === token);
    const paid = await tryPayment(pool, config, config.networks[network]!, builds, { token, id, record });
    if (!paid) throw new NoHolderError(`Nobody was found who holds ${token}`);
    const { holder, result } = paid;
    const { plain, muxed, deposit, twin_w: w, twin_m: m, signers } = result;
    return {
      network,
      token,
      symbol: record?.symbol ?? null,
      id,
      ledger: result.ledger,
      today: { plain, muxed },
      // A twin has to work for both kinds of recipient, a contract and an account.
      with_wira: { deposit, twin: { arrived: w.arrived && m.arrived, named: w.named && m.named, error: w.error ?? m.error } },
      signed_by: signers.length === 0 ? "nobody" : signers.length === 1 && signers[0] === holder ? "payer" : "others",
      seconds: Math.round((now() - started) / 100) / 10,
    };
  };
}
