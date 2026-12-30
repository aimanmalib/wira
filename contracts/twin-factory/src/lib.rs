//! Opens one twin for each token, at an address that follows from this factory and the token.
//!
//! Anyone may open a twin, because there is nothing to choose: the code is fixed when the factory is deployed and the
//! only argument is the token. Whoever knows the factory can compute the address and needs no list of twins.
#![no_std]

use soroban_sdk::{
    contract, contractimpl, symbol_short, token::TokenClient, xdr::ToXdr, Address, BytesN, ContractExecutable, Env,
    Symbol,
};

#[cfg(test)]
mod test;

const WASM: Symbol = symbol_short!("wasm");
/// Ledgers close about every five seconds.
const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 29 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

#[contract]
pub struct TwinFactory;

#[contractimpl]
impl TwinFactory {
    pub fn __constructor(env: Env, twin_wasm: BytesN<32>) {
        env.storage().instance().set(&WASM, &twin_wasm);
    }

    /// The address of the twin of `token`, whether it is open or not.
    pub fn twin_of(env: Env, token: Address) -> Address {
        env.deployer().with_current_contract(salt(&env, &token)).deployed_address()
    }

    /// Deploys the twin of `token` if it is not there yet, and returns its address.
    pub fn open(env: Env, token: Address) -> Address {
        let deployer = env.deployer().with_current_contract(salt(&env, &token));
        let twin = deployer.deployed_address();
        if !twin.exists() {
            // Fails here when `token` is not a token.
            TokenClient::new(&env, &token).decimals();
            let wasm: BytesN<32> = env.storage().instance().get(&WASM).unwrap();
            deployer.deploy_contract(ContractExecutable::Wasm(wasm), (token,));
        }
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        twin
    }
}

/// SHA-256 of the token as an XDR `ScVal`.
fn salt(env: &Env, token: &Address) -> BytesN<32> {
    env.crypto().sha256(&token.clone().to_xdr(env)).into()
}
