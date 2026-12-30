//! Gives each customer id a plain contract address, for tokens that refuse a muxed address or drop its id.
//!
//! The address follows from this factory, the base address and the id. It is known before anything is deployed, so a
//! customer can pay it first, from any wallet that can pay a contract. `sweep` then deploys the small contract at that
//! address, moves the money to the base address and names the id in a `credited` event.
//!
//! The factory holds no money and has no administrator. Anyone may call `sweep`, because the money can only go to the
//! base address. A recipient should trust `credited` events from a factory id it knows, and only for tokens it accepts.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, symbol_short, token::TokenClient, xdr::ToXdr,
    Address, Bytes, BytesN, ContractExecutable, Env, MuxedAddress, Symbol,
};

#[cfg(test)]
mod test;

const WASM: Symbol = symbol_short!("wasm");
/// Ledgers close about every five seconds.
const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 29 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

#[contractclient(name = "DepositClient")]
pub trait DepositInterface {
    fn flush(env: Env, token: Address);
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// The address carries no id, so there is no customer to make an address for.
    NotMuxed = 1,
    /// The factory could never pay the tokens out again.
    FactoryIsDestination = 2,
    /// The balance of the base address did not grow.
    NothingArrived = 3,
}

#[contractevent(topics = ["credited"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Credited {
    /// The base address that received the money.
    #[topic]
    pub dest: Address,
    #[topic]
    pub token: Address,
    /// The plain address the customer paid.
    pub deposit: Address,
    /// How much the balance of `dest` grew, which is less than what was paid if the token charges a fee.
    pub amount: i128,
    pub to_muxed_id: u64,
}

#[contract]
pub struct DepositFactory;

#[contractimpl]
impl DepositFactory {
    pub fn __constructor(env: Env, deposit_wasm: BytesN<32>) {
        env.storage().instance().set(&WASM, &deposit_wasm);
    }

    /// The plain address to show to the customer behind `to`. Nothing is deployed.
    pub fn address_of(env: Env, to: MuxedAddress) -> Result<Address, Error> {
        let (dest, id) = split(&env, &to)?;
        Ok(env.deployer().with_current_contract(salt(&env, &dest, id)).deployed_address())
    }

    /// Moves what the customer's address holds in `token` to the base address of `to`, publishes the id, and returns
    /// the amount that arrived.
    pub fn sweep(env: Env, token: Address, to: MuxedAddress) -> Result<i128, Error> {
        let (dest, to_muxed_id) = split(&env, &to)?;
        let deployer = env.deployer().with_current_contract(salt(&env, &dest, to_muxed_id));
        let deposit = deployer.deployed_address();
        if !deposit.exists() {
            let wasm: BytesN<32> = env.storage().instance().get(&WASM).unwrap();
            let args = (env.current_contract_address(), dest.clone());
            deployer.deploy_contract(ContractExecutable::Wasm(wasm), args);
        }

        let client = TokenClient::new(&env, &token);
        let before = client.balance(&dest);
        DepositClient::new(&env, &deposit).flush(&token);
        let amount = client.balance(&dest) - before;
        if amount <= 0 {
            return Err(Error::NothingArrived);
        }

        Credited { dest, token, deposit, amount, to_muxed_id }.publish(&env);
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(amount)
    }
}

fn split(env: &Env, to: &MuxedAddress) -> Result<(Address, u64), Error> {
    let id = to.id().ok_or(Error::NotMuxed)?;
    let dest = to.address();
    if dest == env.current_contract_address() {
        return Err(Error::FactoryIsDestination);
    }
    Ok((dest, id))
}

/// SHA-256 of the base address as an XDR `ScVal`, followed by the id as eight bytes, most significant first.
fn salt(env: &Env, dest: &Address, id: u64) -> BytesN<32> {
    let mut bytes: Bytes = dest.clone().to_xdr(env);
    bytes.append(&Bytes::from_array(env, &id.to_be_bytes()));
    env.crypto().sha256(&bytes).into()
}
