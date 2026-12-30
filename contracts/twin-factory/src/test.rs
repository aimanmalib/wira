extern crate std;

use crate::{TwinFactory, TwinFactoryClient, TTL_EXTEND_TO, TTL_THRESHOLD};
use sample_legacy_token::{SampleLegacyToken, SampleLegacyTokenClient};
use soroban_sdk::{
    testutils::{storage::Instance as _, Address as _, MuxedAddress as _},
    Address, Bytes, BytesN, Env, MuxedAddress,
};
use twin::TwinClient;

/// The same bytes as `fixtures/own-wasm/twin.wasm`.
const TWIN: &[u8] = include_bytes!("../../../fixtures/own-wasm/twin.wasm");

fn setup() -> (Env, Address) {
    let env = Env::default();
    let wasm: BytesN<32> = env.deployer().upload_contract_wasm(Bytes::from_slice(&env, TWIN));
    let factory = env.register(TwinFactory, (wasm,));
    (env, factory)
}

#[test]
fn anyone_opens_the_one_twin_of_a_token() {
    let (env, factory) = setup();
    let factory = TwinFactoryClient::new(&env, &factory);
    let token = env.register(SampleLegacyToken, ());
    // Known before it exists. Nobody signs anything here.
    let twin = factory.twin_of(&token);
    assert!(!twin.exists());
    assert_eq!(factory.open(&token), twin);
    assert!(twin.exists());
    assert_eq!(TwinClient::new(&env, &twin).token(), token);
    // The second time there is nothing left to do.
    assert_eq!(factory.open(&token), twin);
}

#[test]
fn the_opened_twin_pays_a_muxed_address() {
    let (env, factory) = setup();
    env.mock_all_auths();
    let token = env.register(SampleLegacyToken, ());
    let payer = Address::generate(&env);
    SampleLegacyTokenClient::new(&env, &token).mint(&payer, &100);
    let twin = TwinClient::new(&env, &TwinFactoryClient::new(&env, &factory).open(&token));
    let to = MuxedAddress::new(Address::generate(&env), 7);
    twin.transfer(&payer, &to, &40);
    assert_eq!((twin.balance(&payer), twin.balance(&to.address())), (60, 40));
}

#[test]
fn each_token_and_each_factory_has_its_own_twin() {
    let (env, factory) = setup();
    let wasm: BytesN<32> = env.deployer().upload_contract_wasm(Bytes::from_slice(&env, TWIN));
    let other = env.register(TwinFactory, (wasm,));
    let (a, b) = (env.register(SampleLegacyToken, ()), env.register(SampleLegacyToken, ()));
    let first = TwinFactoryClient::new(&env, &factory);
    assert_ne!(first.twin_of(&a), first.twin_of(&b));
    assert_ne!(first.twin_of(&a), TwinFactoryClient::new(&env, &other).twin_of(&a));
}

#[test]
fn refuses_what_is_not_a_token() {
    let (env, factory) = setup();
    let client = TwinFactoryClient::new(&env, &factory);
    for not_a_token in [Address::generate(&env), factory.clone()] {
        assert!(client.try_open(&not_a_token).is_err());
        assert!(!client.twin_of(&not_a_token).exists());
    }
}

#[test]
fn opening_extends_the_life_of_the_factory() {
    let (env, factory) = setup();
    let ttl = || env.as_contract(&factory, || env.storage().instance().get_ttl());
    assert!(ttl() < TTL_THRESHOLD);
    TwinFactoryClient::new(&env, &factory).open(&env.register(SampleLegacyToken, ()));
    assert_eq!(ttl(), TTL_EXTEND_TO);
}
