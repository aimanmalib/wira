//! The plain address of one customer.
//!
//! It is deployed by the factory the first time its money is moved. It can only send to its owner, which is set once,
//! and it has no administrator and no upgrade path.
#![no_std]

use soroban_sdk::{contract, contractimpl, symbol_short, token::TokenClient, Address, Env, Symbol};

const FACTORY: Symbol = symbol_short!("factory");
const OWNER: Symbol = symbol_short!("owner");

#[contract]
pub struct Deposit;

#[contractimpl]
impl Deposit {
    pub fn __constructor(env: Env, factory: Address, owner: Address) {
        env.storage().instance().set(&FACTORY, &factory);
        env.storage().instance().set(&OWNER, &owner);
    }

    /// Sends the whole balance of `token` to the owner. Only the factory may call this, so that each movement leaves a
    /// `credited` event.
    pub fn flush(env: Env, token: Address) {
        let factory: Address = env.storage().instance().get(&FACTORY).unwrap();
        factory.require_auth();
        let owner: Address = env.storage().instance().get(&OWNER).unwrap();
        let client = TokenClient::new(&env, &token);
        let own = env.current_contract_address();
        let amount = client.balance(&own);
        if amount > 0 {
            client.transfer(&own, &owner, &amount);
        }
    }
}
