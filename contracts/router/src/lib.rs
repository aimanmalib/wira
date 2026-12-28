//! Pays a muxed address (M or W) in a token whose `transfer` only accepts a plain address.
//!
//! The token moves from the payer straight to the base address, and the id is published in a `routed` event next to
//! the amount that arrived. The router keeps no storage, has no administrator and cannot be upgraded.
//!
//! A recipient should trust `routed` events from a router id it knows, and only for tokens it accepts: the measured
//! amount is as truthful as the token's own `balance`.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, token::TokenClient, Address, Env, MuxedAddress,
};

#[cfg(test)]
mod test;

/// Ledgers close about every five seconds.
const DAY_IN_LEDGERS: u32 = 17_280;
/// A payment extends the life of the router when less than this is left.
const TTL_THRESHOLD: u32 = 29 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NonPositiveAmount = 1,
    /// The destination carries no id. Pay it with the token's own `transfer`.
    NotMuxed = 2,
    /// The balance of the destination did not grow.
    NothingReceived = 3,
    /// The router could never pay the tokens out again.
    RouterIsDestination = 4,
}

/// Not called `transfer`, because explorers count every `transfer` event as a token movement.
#[contractevent(topics = ["routed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Routed {
    /// The base address that was paid.
    #[topic]
    pub dest: Address,
    #[topic]
    pub token: Address,
    pub from: Address,
    /// How much the balance of `dest` grew, which is less than what was sent if the token charges a fee.
    pub amount: i128,
    pub to_muxed_id: u64,
}

#[contract]
pub struct Router;

#[contractimpl]
impl Router {
    /// Moves `amount` of `token` from `from` to the base address of `to`, publishes the id of `to`, and returns the
    /// amount that arrived. `from` authorizes all four arguments, so nobody else can change the id.
    pub fn pay(env: Env, token: Address, from: Address, to: MuxedAddress, amount: i128) -> Result<i128, Error> {
        from.require_auth();
        if amount <= 0 {
            return Err(Error::NonPositiveAmount);
        }
        let to_muxed_id = to.id().ok_or(Error::NotMuxed)?;
        let dest = to.address();
        if dest == env.current_contract_address() {
            return Err(Error::RouterIsDestination);
        }

        let client = TokenClient::new(&env, &token);
        let before = client.balance(&dest);
        client.transfer(&from, &dest, &amount);
        let received = client.balance(&dest) - before;
        if received <= 0 {
            return Err(Error::NothingReceived);
        }

        Routed { dest, token, from, amount: received, to_muxed_id }.publish(&env);
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(received)
    }
}
