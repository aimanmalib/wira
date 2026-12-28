//! Mock token for the Wira testnet demo. It has no value and anyone can mint it.
//!
//! Its `transfer` takes `to: Address`, the signature many tokens on mainnet have, so the host refuses a muxed
//! destination before the contract runs. It has only what a payment needs: no allowances and no burn.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address, Env, String,
};

/// Ledgers close about every five seconds.
const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 29 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NonPositiveAmount = 1,
    InsufficientBalance = 2,
}

#[contracttype]
enum DataKey {
    Balance(Address),
}

#[contractevent(data_format = "single-value")]
pub struct Transfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contractevent(data_format = "single-value")]
pub struct Mint {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contract]
pub struct SampleLegacyToken;

#[contractimpl]
impl SampleLegacyToken {
    /// Open to anyone: this token exists to be paid around in a demo.
    pub fn mint(env: Env, to: Address, amount: i128) {
        check_positive(&env, amount);
        credit(&env, &to, amount);
        Mint { to, amount }.publish(&env);
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        check_positive(&env, amount);
        let left = Self::balance(env.clone(), from.clone()) - amount;
        if left < 0 {
            panic_with_error!(&env, Error::InsufficientBalance);
        }
        write_balance(&env, &from, left);
        credit(&env, &to, amount);
        Transfer { from, to, amount }.publish(&env);
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&DataKey::Balance(id)).unwrap_or(0)
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }

    pub fn name(env: Env) -> String {
        String::from_str(&env, "Wira sample token (mock)")
    }

    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "WMOCK")
    }
}

fn check_positive(env: &Env, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, Error::NonPositiveAmount);
    }
}

fn credit(env: &Env, to: &Address, amount: i128) {
    let balance = SampleLegacyToken::balance(env.clone(), to.clone());
    write_balance(env, to, balance + amount);
}

fn write_balance(env: &Env, id: &Address, amount: i128) {
    let key = DataKey::Balance(id.clone());
    env.storage().persistent().set(&key, &amount);
    env.storage().persistent().extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::{Address as _, MuxedAddress as _},
        vec, IntoVal, MuxedAddress, Symbol, Val,
    };

    #[test]
    fn refuses_a_muxed_destination_and_accepts_its_base_address() {
        let env = Env::default();
        env.mock_all_auths();
        let token = env.register(SampleLegacyToken, ());
        let client = SampleLegacyTokenClient::new(&env, &token);
        let (from, base) = (Address::generate(&env), Address::generate(&env));
        client.mint(&from, &100);

        let transfer = |to: Val| {
            let args = vec![&env, from.into_val(&env), to, 40_i128.into_val(&env)];
            env.try_invoke_contract::<(), soroban_sdk::Error>(&token, &Symbol::new(&env, "transfer"), args)
        };
        assert!(transfer(MuxedAddress::new(base.clone(), 7).to_val()).is_err());
        assert_eq!((client.balance(&from), client.balance(&base)), (100, 0));
        assert_eq!(transfer(base.to_val()), Ok(Ok(())));
        assert_eq!((client.balance(&from), client.balance(&base)), (60, 40));
    }

    #[test]
    fn refuses_overdrafts_and_non_positive_amounts() {
        let env = Env::default();
        env.mock_all_auths();
        let client = SampleLegacyTokenClient::new(&env, &env.register(SampleLegacyToken, ()));
        let (from, to) = (Address::generate(&env), Address::generate(&env));
        client.mint(&from, &100);
        assert_eq!(client.try_transfer(&from, &to, &101), Err(Ok(Error::InsufficientBalance.into())));
        for amount in [0, -1] {
            assert_eq!(client.try_transfer(&from, &to, &amount), Err(Ok(Error::NonPositiveAmount.into())));
            assert_eq!(client.try_mint(&to, &amount), Err(Ok(Error::NonPositiveAmount.into())));
        }
        assert_eq!((client.balance(&from), client.balance(&to)), (100, 0));
    }

    #[test]
    fn needs_the_authorization_of_the_payer() {
        let env = Env::default();
        let client = SampleLegacyTokenClient::new(&env, &env.register(SampleLegacyToken, ()));
        let (from, to) = (Address::generate(&env), Address::generate(&env));
        client.mint(&from, &100);
        assert!(client.try_transfer(&from, &to, &1).is_err());
    }
}
