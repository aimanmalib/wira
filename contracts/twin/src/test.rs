extern crate std;

use crate::{Error, Twin, TwinClient, TTL_EXTEND_TO, TTL_THRESHOLD};
use sample_legacy_token::{SampleLegacyToken, SampleLegacyTokenClient};
use soroban_sdk::{
    contract, contractimpl, map, symbol_short,
    testutils::{storage::Instance as _, Address as _, Events as _, MockAuth, MockAuthInvoke, MuxedAddress as _},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, IntoVal, Map, MuxedAddress, String, Symbol, Val,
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

struct Setup {
    env: Env,
    twin: Address,
    /// A sample token that refuses muxed addresses. `payer` holds 100 of it.
    token: Address,
    payer: Address,
}

impl Setup {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        let token = env.register(SampleLegacyToken, ());
        let twin = env.register(Twin, (&token,));
        let payer = Address::generate(&env);
        SampleLegacyTokenClient::new(&env, &token).mint(&payer, &100);
        Setup { env, twin, token, payer }
    }

    fn client(&self) -> TwinClient<'_> {
        TwinClient::new(&self.env, &self.twin)
    }

    fn balance(&self, id: &Address) -> i128 {
        TokenClient::new(&self.env, &self.token).balance(id)
    }

    /// The twin emitted one event in the last call: `transfer` from `payer` to `to`, with this data.
    fn assert_event(&self, to: &Address, data: Val) {
        let topics = (symbol_short!("transfer"), &self.payer, to).into_val(&self.env);
        let events = self.env.events().all().filter_by_contract(&self.twin);
        assert_eq!(events, vec![&self.env, (self.twin.clone(), topics, data)]);
    }
}

#[test]
fn moves_the_token_and_keeps_the_id() {
    for (base, muxed, id) in DESTINATIONS {
        let s = Setup::new();
        let (base, muxed) = (Address::from_str(&s.env, base), MuxedAddress::from_str(&s.env, muxed));
        // The token itself refuses the same call.
        let args = (&s.payer, &muxed, 40_i128).into_val(&s.env);
        let name = Symbol::new(&s.env, "transfer");
        assert!(s.env.try_invoke_contract::<Val, soroban_sdk::Error>(&s.token, &name, args).is_err());

        s.client().transfer(&s.payer, &muxed, &40);
        let data: Map<Symbol, Val> = map![
            &s.env,
            (Symbol::new(&s.env, "amount"), 40_i128.into_val(&s.env)),
            (Symbol::new(&s.env, "to_muxed_id"), id.into_val(&s.env)),
        ];
        s.assert_event(&base, data.into_val(&s.env));
        assert_eq!((s.balance(&s.payer), s.balance(&base), s.balance(&s.twin)), (60, 40, 0));
    }
}

#[test]
fn a_payment_without_an_id_emits_the_amount_alone() {
    for (base, ..) in DESTINATIONS {
        let s = Setup::new();
        let base = Address::from_str(&s.env, base);
        s.client().transfer(&s.payer, &base, &40);
        s.assert_event(&base, 40_i128.into_val(&s.env));
        assert_eq!(s.balance(&base), 40);
    }
}

#[test]
fn shows_what_the_token_shows() {
    let s = Setup::new();
    let token = TokenClient::new(&s.env, &s.token);
    assert_eq!(s.client().token(), s.token);
    assert_eq!(s.client().balance(&s.payer), 100);
    assert_eq!(s.client().decimals(), token.decimals());
    assert_eq!(s.client().symbol(), token.symbol());
    // The name says which of the two a wallet is showing.
    assert_eq!(token.name(), String::from_str(&s.env, "Wira sample token (mock)"));
    assert_eq!(s.client().name(), String::from_str(&s.env, "Wira sample token (mock), with customer id"));
    // A payment made with the token itself shows here too, because there is one balance and not two.
    token.transfer(&s.payer, Address::generate(&s.env), &30);
    assert_eq!(s.client().balance(&s.payer), 70);
}

#[test]
fn one_signature_covers_the_id_the_amount_and_the_token_call() {
    let s = Setup::new();
    let base = Address::generate(&s.env);
    let to = MuxedAddress::new(base.clone(), 7);
    let transfer = MockAuthInvoke {
        contract: &s.token,
        fn_name: "transfer",
        args: (&s.payer, &base, 40_i128).into_val(&s.env),
        sub_invokes: &[],
    };
    let args = (&s.payer, &to, 40_i128).into_val(&s.env);
    let sign = |sub_invokes: &[MockAuthInvoke]| {
        let invoke = MockAuthInvoke {
            contract: &s.twin,
            fn_name: "transfer",
            args: soroban_sdk::Vec::clone(&args),
            sub_invokes,
        };
        s.env.mock_auths(&[MockAuth { address: &s.payer, invoke: &invoke }]);
    };
    // Without the call of the token below it, the signature is not enough.
    sign(&[]);
    assert!(s.client().try_transfer(&s.payer, &to, &40).is_err());
    let another_base = MuxedAddress::new(Address::generate(&s.env), 7);
    for (to, amount) in [(&MuxedAddress::new(base.clone(), 8), 40), (&another_base, 40), (&to, 41)] {
        sign(core::slice::from_ref(&transfer));
        assert!(s.client().try_transfer(&s.payer, to, &amount).is_err());
    }
    assert_eq!(s.balance(&s.payer), 100);
    sign(&[transfer]);
    s.client().transfer(&s.payer, &to, &40);
    assert_eq!(s.balance(&base), 40);
}

#[test]
fn refuses_what_it_could_not_pay_out_or_report() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, DESTINATIONS[1].1);
    for amount in [0, -1, i128::MIN] {
        assert_eq!(s.client().try_transfer(&s.payer, &to, &amount), Err(Ok(Error::NonPositiveAmount.into())));
    }
    let own = MuxedAddress::new(s.twin.clone(), 1);
    assert_eq!(s.client().try_transfer(&s.payer, &own, &1), Err(Ok(Error::TwinIsDestination.into())));
    assert!(s.client().try_transfer(&s.payer, &to, &101).is_err());
    assert_eq!((s.balance(&s.payer), s.balance(&s.twin)), (100, 0));

    let stuck = s.env.register(Twin, (s.env.register(StuckToken, ()),));
    let refused = TwinClient::new(&s.env, &stuck).try_transfer(&s.payer, &to, &1);
    assert_eq!(refused, Err(Ok(Error::NothingReceived.into())));
    // This token would let the amount through, so the refusal is the twin's own.
    for amount in [0, -1] {
        let refused = TwinClient::new(&s.env, &stuck).try_transfer(&s.payer, &to, &amount);
        assert_eq!(refused, Err(Ok(Error::NonPositiveAmount.into())));
    }
}

#[test]
fn works_for_an_asset_contract_too() {
    let s = Setup::new();
    let sac = s.env.register_stellar_asset_contract_v2(Address::generate(&s.env)).address();
    StellarAssetClient::new(&s.env, &sac).mint(&s.payer, &50);
    let twin = s.env.register(Twin, (&sac,));
    let to = MuxedAddress::from_str(&s.env, DESTINATIONS[1].1);
    TwinClient::new(&s.env, &twin).transfer(&s.payer, &to, &50);
    assert_eq!(TokenClient::new(&s.env, &sac).balance(&to.address()), 50);
}

#[test]
fn a_payment_extends_the_life_of_the_twin() {
    let s = Setup::new();
    let ttl = || s.env.as_contract(&s.twin, || s.env.storage().instance().get_ttl());
    assert!(ttl() < TTL_THRESHOLD);
    s.client().transfer(&s.payer, MuxedAddress::from_str(&s.env, DESTINATIONS[0].1), &1);
    assert_eq!(ttl(), TTL_EXTEND_TO);
}

/// Accepts every transfer and moves nothing.
#[contract]
pub struct StuckToken;

#[contractimpl]
impl StuckToken {
    pub fn balance(_env: Env, _id: Address) -> i128 {
        5
    }

    pub fn transfer(_env: Env, from: Address, _to: Address, _amount: i128) {
        from.require_auth();
    }
}
