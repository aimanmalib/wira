//! A second contract for a token whose `transfer` refuses a muxed address or drops its id.
//!
//! The twin holds nothing. Its balances, symbol and decimals are the token's own, read on each call, much as a Stellar
//! Asset Contract shows the balances of a classic asset. Its `transfer` takes a muxed address, moves the token from the
//! payer straight to the base address, and names the id in the standard `transfer` event.
//!
//! The parameter is called `to_muxed`, because wallets look for that name before they offer an id.
//!
//! There is no administrator and no upgrade. A recipient should trust the events of the twin that the factory computes
//! for a token it accepts, and of no other contract.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, panic_with_error, symbol_short, token::TokenClient, Address,
    Env, MuxedAddress, String, Symbol,
};

#[cfg(test)]
mod test;

const TOKEN: Symbol = symbol_short!("token");
const MARK: &[u8] = b", with customer id";
/// Ledgers close about every five seconds.
const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 29 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NonPositiveAmount = 1,
    /// The balance of the destination did not grow.
    NothingReceived = 2,
    /// The twin could never pay the tokens out again.
    TwinIsDestination = 3,
}

#[contractevent(topics = ["transfer"], data_format = "single-value")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Transfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

/// The event of a payment that carries an id. SEP-41 defines both forms.
#[contractevent(topics = ["transfer"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TransferWithId {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    /// How much the balance of `to` grew, which is less than what was sent if the token charges a fee.
    pub amount: i128,
    pub to_muxed_id: u64,
}

#[contract]
pub struct Twin;

#[contractimpl]
impl Twin {
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&TOKEN, &token);
    }

    /// The token behind this twin.
    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&TOKEN).unwrap()
    }

    /// Moves `amount` of the token itself. `from` authorizes this call with the id, and the token's own `transfer`
    /// below it.
    pub fn transfer(env: Env, from: Address, to_muxed: MuxedAddress, amount: i128) {
        from.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::NonPositiveAmount);
        }
        let to = to_muxed.address();
        if to == env.current_contract_address() {
            panic_with_error!(&env, Error::TwinIsDestination);
        }

        let token = client(&env);
        let before = token.balance(&to);
        token.transfer(&from, &to, &amount);
        let amount = token.balance(&to) - before;
        if amount <= 0 {
            panic_with_error!(&env, Error::NothingReceived);
        }

        match to_muxed.id() {
            Some(to_muxed_id) => TransferWithId { from, to, amount, to_muxed_id }.publish(&env),
            None => Transfer { from, to, amount }.publish(&env),
        }
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        client(&env).balance(&id)
    }

    pub fn decimals(env: Env) -> u32 {
        client(&env).decimals()
    }

    /// The token's name with a mark, so that a wallet that lists both shows which one keeps the id.
    pub fn name(env: Env) -> String {
        let mut name = client(&env).name().to_bytes();
        name.extend_from_slice(MARK);
        name.to_string()
    }

    pub fn symbol(env: Env) -> String {
        client(&env).symbol()
    }
}

fn client(env: &Env) -> TokenClient<'_> {
    TokenClient::new(env, &env.storage().instance().get(&TOKEN).unwrap())
}
