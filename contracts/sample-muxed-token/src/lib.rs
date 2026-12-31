//! The mock token of the Wira testnet demo after the change. It has no value and anyone can mint it.
//!
//! The same contract as `sample-legacy-token`, except that `transfer` takes `to_muxed: MuxedAddress` and names the id in
//! its event. A payment to a plain address works as before and emits the same event as before.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address, Env, MuxedAddress,
    String,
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

/// The event of a payment that carries an id. SEP-41 defines both forms.
#[contractevent(topics = ["transfer"])]
pub struct TransferWithId {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
    pub to_muxed_id: u64,
}

#[contractevent(data_format = "single-value")]
pub struct Mint {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contract]
pub struct SampleMuxedToken;

#[contractimpl]
impl SampleMuxedToken {
    /// Open to anyone: this token exists to be paid around in a demo.
    pub fn mint(env: Env, to: Address, amount: i128) {
        check_positive(&env, amount);
        credit(&env, &to, amount);
        Mint { to, amount }.publish(&env);
    }

    pub fn transfer(env: Env, from: Address, to_muxed: MuxedAddress, amount: i128) {
        from.require_auth();
        check_positive(&env, amount);
        let left = Self::balance(env.clone(), from.clone()) - amount;
        if left < 0 {
            panic_with_error!(&env, Error::InsufficientBalance);
        }
        write_balance(&env, &from, left);
        let (to, id) = (to_muxed.address(), to_muxed.id());
        credit(&env, &to, amount);
        match id {
            Some(to_muxed_id) => TransferWithId { from, to, amount, to_muxed_id }.publish(&env),
            None => Transfer { from, to, amount }.publish(&env),
        }
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&DataKey::Balance(id)).unwrap_or(0)
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }

    pub fn name(env: Env) -> String {
        String::from_str(&env, "Wira sample token, changed (mock)")
    }

    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "WMOCKM")
    }
}

fn check_positive(env: &Env, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, Error::NonPositiveAmount);
    }
}

fn credit(env: &Env, to: &Address, amount: i128) {
    let balance = SampleMuxedToken::balance(env.clone(), to.clone());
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
        map, symbol_short,
        testutils::{Address as _, Events as _, MockAuth, MockAuthInvoke, MuxedAddress as _},
        vec, IntoVal, Map, Symbol, Val,
    };

    // Test vectors of SEP-23. Zero is an id too, and 2^63 does not fit in a signed 64-bit integer.
    const DESTINATIONS: [(&str, &str, u64); 2] = [
        (
            "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ",
            "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUQ",
            0,
        ),
        (
            "CA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUWDA",
            "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAACWJY",
            1 << 63,
        ),
    ];

    fn token(env: &Env) -> (SampleMuxedTokenClient<'_>, Address) {
        let client = SampleMuxedTokenClient::new(env, &env.register(SampleMuxedToken, ()));
        let from = Address::generate(env);
        client.mint(&from, &100);
        (client, from)
    }

    /// The last call emitted one event: `transfer` from `from` to `to`, with this data.
    fn assert_transfer(env: &Env, token: &Address, from: &Address, to: &Address, data: Val) {
        let topics = (symbol_short!("transfer"), from, to).into_val(env);
        assert_eq!(env.events().all(), vec![env, (token.clone(), topics, data)]);
    }

    #[test]
    fn credits_the_base_address_and_names_the_id() {
        for (base, muxed, id) in DESTINATIONS {
            let env = Env::default();
            env.mock_all_auths();
            let (client, from) = token(&env);
            let base = Address::from_str(&env, base);
            client.transfer(&from, MuxedAddress::from_str(&env, muxed), &40);
            let data: Map<Symbol, Val> = map![
                &env,
                (Symbol::new(&env, "amount"), 40_i128.into_val(&env)),
                (Symbol::new(&env, "to_muxed_id"), id.into_val(&env)),
            ];
            assert_transfer(&env, &client.address, &from, &base, data.into_val(&env));
            assert_eq!((client.balance(&from), client.balance(&base)), (60, 40));
        }
    }

    #[test]
    fn a_plain_payment_emits_the_same_event_as_before() {
        for (base, ..) in DESTINATIONS {
            let env = Env::default();
            env.mock_all_auths();
            let (client, from) = token(&env);
            let base = Address::from_str(&env, base);
            client.transfer(&from, &base, &40);
            assert_transfer(&env, &client.address, &from, &base, 40_i128.into_val(&env));
            assert_eq!((client.balance(&from), client.balance(&base)), (60, 40));
        }
    }

    #[test]
    fn refuses_overdrafts_and_non_positive_amounts() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, from) = token(&env);
        let to = MuxedAddress::new(Address::generate(&env), 7);
        assert_eq!(client.try_transfer(&from, &to, &101), Err(Ok(Error::InsufficientBalance.into())));
        for amount in [0, -1] {
            assert_eq!(client.try_transfer(&from, &to, &amount), Err(Ok(Error::NonPositiveAmount.into())));
            assert_eq!(client.try_mint(&to.address(), &amount), Err(Ok(Error::NonPositiveAmount.into())));
        }
        assert_eq!((client.balance(&from), client.balance(&to.address())), (100, 0));
    }

    #[test]
    fn the_payer_authorizes_the_id() {
        let env = Env::default();
        let (client, from) = token(&env);
        let base = Address::generate(&env);
        let (signed, other) = (MuxedAddress::new(base.clone(), 7), MuxedAddress::new(base, 8));
        let authorize = || {
            env.mock_auths(&[MockAuth {
                address: &from,
                invoke: &MockAuthInvoke {
                    contract: &client.address,
                    fn_name: "transfer",
                    args: (&from, &signed, 40_i128).into_val(&env),
                    sub_invokes: &[],
                },
            }]);
        };
        authorize();
        assert!(client.try_transfer(&from, &other, &40).is_err());
        authorize();
        assert!(client.try_transfer(&from, &signed, &40).is_ok());
    }
}
