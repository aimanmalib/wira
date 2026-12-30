extern crate std;

mod tokens;

use crate::{Credited, DepositFactory, DepositFactoryClient, Error, DAY_IN_LEDGERS, TTL_EXTEND_TO, TTL_THRESHOLD};
use sample_legacy_token::{SampleLegacyToken, SampleLegacyTokenClient};
use serde_json::Value;
use soroban_sdk::{
    testutils::{storage::Instance as _, Address as _, Events as _, Ledger as _, MuxedAddress as _},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Bytes, BytesN, Env, Event, IntoVal, MuxedAddress, Symbol, Val,
};
use std::{borrow::ToOwned, vec::Vec};
use tokens::{fee::FeeToken, reentrant::ReentrantToken, stuck::StuckToken};

// Test vectors of SEP-23. The last one has id 2^63, which a signed 64-bit integer cannot hold.
const ACCOUNT: &str = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const CONTRACT: &str = "CA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUWDA";
const MUXED_CONTRACT: &str = "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAACWJY";
/// The same bytes as `fixtures/own-wasm/deposit.wasm`.
const DEPOSIT: &[u8] = include_bytes!("../../../../fixtures/own-wasm/deposit.wasm");
const SAVED: &str = include_str!("../../../../fixtures/deposit-addresses.json");

const FUNDS: i128 = 1_000_000_000;

struct Setup {
    env: Env,
    factory: Address,
    /// A sample token that refuses muxed addresses. `payer` holds `FUNDS` of it.
    token: Address,
    payer: Address,
}

impl Setup {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        let factory = env.register(DepositFactory, (deposit_wasm(&env),));
        let token = env.register(SampleLegacyToken, ());
        let payer = Address::generate(&env);
        SampleLegacyTokenClient::new(&env, &token).mint(&payer, &FUNDS);
        Setup { env, factory, token, payer }
    }

    fn client(&self) -> DepositFactoryClient<'_> {
        DepositFactoryClient::new(&self.env, &self.factory)
    }

    fn balance(&self, token: &Address, id: &Address) -> i128 {
        TokenClient::new(&self.env, token).balance(id)
    }

    fn pay(&self, token: &Address, to: &Address, amount: i128) {
        TokenClient::new(&self.env, token).transfer(&self.payer, to, &amount);
    }

    /// The `credited` events of the last call, compared as XDR.
    fn assert_credited(&self, expected: &[Credited]) {
        let expected: Vec<_> = expected.iter().map(|event| event.to_xdr(&self.env, &self.factory)).collect();
        assert_eq!(self.env.events().all().filter_by_contract(&self.factory), expected);
    }
}

fn deposit_wasm(env: &Env) -> BytesN<32> {
    env.deployer().upload_contract_wasm(Bytes::from_slice(env, DEPOSIT))
}

#[test]
fn a_token_that_refuses_the_id_is_paid_and_credited() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    // The token refuses the muxed address itself.
    let args = (&s.payer, &to, 100_i128).into_val(&s.env);
    let direct = s.env.try_invoke_contract::<Val, soroban_sdk::Error>(&s.token, &Symbol::new(&s.env, "transfer"), args);
    assert!(direct.is_err());

    // The customer pays a plain address at which nothing exists yet.
    let deposit = s.client().address_of(&to);
    assert!(!deposit.exists());
    s.pay(&s.token, &deposit, 100);
    assert!(!deposit.exists());

    assert_eq!(s.client().sweep(&s.token, &to), 100);
    s.assert_credited(&[Credited {
        dest: to.address(),
        token: s.token.clone(),
        deposit: deposit.clone(),
        amount: 100,
        to_muxed_id: 1 << 63,
    }]);
    assert!(deposit.exists());
    assert_eq!(s.balance(&s.token, &to.address()), 100);
    assert_eq!(s.balance(&s.token, &deposit), 0);
}

#[test]
fn later_deposits_use_the_same_address() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let deposit = s.client().address_of(&to);
    for amount in [100, 7] {
        s.pay(&s.token, &deposit, amount);
        assert_eq!(s.client().sweep(&s.token, &to), amount);
        assert_eq!(s.client().address_of(&to), deposit);
    }
    assert_eq!(s.balance(&s.token, &to.address()), 107);
    // One address serves each token, also one that did not exist when the address was first used.
    let other = s.env.register(SampleLegacyToken, ());
    SampleLegacyTokenClient::new(&s.env, &other).mint(&deposit, &5);
    assert_eq!(s.client().sweep(&other, &to), 5);
}

#[test]
fn each_id_each_base_and_each_factory_has_its_own_address() {
    let s = Setup::new();
    let contract = Address::from_str(&s.env, CONTRACT);
    let account = Address::from_str(&s.env, ACCOUNT);
    let mut seen = Vec::new();
    for base in [&contract, &account] {
        for id in [0, 1, 256, u64::MAX] {
            seen.push(s.client().address_of(MuxedAddress::new(base.clone(), id)));
        }
    }
    let other = s.env.register(DepositFactory, (deposit_wasm(&s.env),));
    seen.push(DepositFactoryClient::new(&s.env, &other).address_of(MuxedAddress::new(contract, 1)));
    for (i, a) in seen.iter().enumerate() {
        assert!(!seen[i + 1..].contains(a), "address {i} is not unique");
    }
}

#[test]
fn a_stranger_can_sweep_but_not_redirect() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let deposit = s.client().address_of(&to);
    s.pay(&s.token, &deposit, 100);
    // From here on nobody signs anything.
    s.env.set_auths(&[]);
    assert_eq!(s.client().sweep(&s.token, &to), 100);
    assert_eq!(s.balance(&s.token, &to.address()), 100);
}

#[test]
fn only_the_factory_can_empty_an_address() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let deposit = s.client().address_of(&to);
    s.pay(&s.token, &deposit, 1);
    s.client().sweep(&s.token, &to);
    s.pay(&s.token, &deposit, 100);
    s.env.set_auths(&[]);
    let args = vec![&s.env, s.token.to_val()];
    let direct = s.env.try_invoke_contract::<Val, soroban_sdk::Error>(&deposit, &Symbol::new(&s.env, "flush"), args);
    assert!(direct.is_err());
    // Nor can anyone move the money with the token itself.
    let args = (&deposit, &s.payer, 100_i128).into_val(&s.env);
    let moved = s.env.try_invoke_contract::<Val, soroban_sdk::Error>(&s.token, &Symbol::new(&s.env, "transfer"), args);
    assert!(moved.is_err());
    assert_eq!(s.balance(&s.token, &deposit), 100);
}

#[test]
fn rejects_a_plain_address_and_the_factory_itself() {
    let s = Setup::new();
    for plain in [ACCOUNT, CONTRACT] {
        let dest = MuxedAddress::from(Address::from_str(&s.env, plain));
        assert_eq!(s.client().try_address_of(&dest), Err(Ok(Error::NotMuxed)));
        assert_eq!(s.client().try_sweep(&s.token, &dest), Err(Ok(Error::NotMuxed)));
    }
    let own = MuxedAddress::new(s.factory.clone(), 1);
    assert_eq!(s.client().try_address_of(&own), Err(Ok(Error::FactoryIsDestination)));
    assert_eq!(s.client().try_sweep(&s.token, &own), Err(Ok(Error::FactoryIsDestination)));
}

#[test]
fn an_empty_address_is_not_credited_and_not_deployed() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let deposit = s.client().address_of(&to);
    // `stuck` says that it holds money and then moves none.
    for token in [s.token.clone(), s.env.register(StuckToken, ())] {
        assert_eq!(s.client().try_sweep(&token, &to), Err(Ok(Error::NothingArrived)));
        s.assert_credited(&[]);
        assert!(!deposit.exists());
    }
}

#[test]
fn reports_measured_amount_for_fee_token() {
    let s = Setup::new();
    let token = s.env.register(FeeToken, (&s.payer, 1_000_i128));
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let deposit = s.client().address_of(&to);
    s.pay(&token, &deposit, 1_000);
    // 10 percent stays behind on the way in, and again on the way to the base address.
    assert_eq!(s.client().sweep(&token, &to), 810);
    assert_eq!(s.balance(&token, &to.address()), 810);
}

#[test]
fn blocks_reentrancy_from_token() {
    let s = Setup::new();
    s.env.mock_all_auths_allowing_non_root_auth();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let deposit = s.client().address_of(&to);
    s.pay(&s.token, &deposit, 10);
    let token = s.env.register(ReentrantToken, (&s.token, &s.factory, &to));
    assert!(s.client().try_sweep(&token, &to).is_err());
    assert_eq!(s.balance(&s.token, &deposit), 10);
    assert_eq!(s.client().sweep(&s.token, &to), 10);
}

#[test]
fn works_for_an_asset_contract_too() {
    let s = Setup::new();
    let sac = s.env.register_stellar_asset_contract_v2(Address::generate(&s.env)).address();
    StellarAssetClient::new(&s.env, &sac).mint(&s.payer, &50);
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    s.pay(&sac, &s.client().address_of(&to), 50);
    assert_eq!(s.client().sweep(&sac, &to), 50);
}

#[test]
fn a_sweep_extends_the_life_of_the_factory() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let ttl = || s.env.as_contract(&s.factory, || s.env.storage().instance().get_ttl());
    assert!(ttl() < TTL_THRESHOLD);
    s.pay(&s.token, &s.client().address_of(&to), 1);
    s.client().sweep(&s.token, &to);
    assert_eq!(ttl(), TTL_EXTEND_TO);
}

/// By then the network has archived the factory, the customer's contract and the balances. Since protocol 23 a call
/// restores what it needs, and the test environment does the same.
#[test]
fn an_address_unused_for_a_year_still_pays_out() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let deposit = s.client().address_of(&to);
    s.pay(&s.token, &deposit, 5);
    assert_eq!(s.client().sweep(&s.token, &to), 5);

    s.env.ledger().with_mut(|ledger| ledger.sequence_number += 365 * DAY_IN_LEDGERS);
    assert_eq!(s.client().address_of(&to), deposit);
    s.pay(&s.token, &deposit, 7);
    assert_eq!(s.client().sweep(&s.token, &to), 7);
    assert_eq!(s.balance(&s.token, &to.address()), 12);
}

/// The saved addresses, which code outside the contract has to compute without asking a node.
#[test]
fn matches_the_address_computed_off_chain() {
    let saved: Value = serde_json::from_str(SAVED).unwrap();
    let text = |value: &Value| value.as_str().unwrap().to_owned();
    let env = Env::default();
    let passphrase = Bytes::from_slice(&env, text(&saved["network_passphrase"]).as_bytes());
    env.ledger().set_network_id(env.crypto().sha256(&passphrase).to_array());
    let factory = Address::from_str(&env, &text(&saved["factory"]));
    env.register_at(&factory, DepositFactory, (deposit_wasm(&env),));
    let client = DepositFactoryClient::new(&env, &factory);
    let addresses = saved["addresses"].as_array().unwrap();
    assert_eq!(addresses.len(), 4);
    for entry in addresses {
        let base = Address::from_str(&env, &text(&entry["base"]));
        let to = MuxedAddress::new(base, text(&entry["id"]).parse::<u64>().unwrap());
        assert_eq!(client.address_of(&to), Address::from_str(&env, &text(&entry["deposit"])));
    }
}
