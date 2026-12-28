extern crate std;

mod tokens;

use crate::{Error, Routed, Router, RouterClient, TTL_EXTEND_TO, TTL_THRESHOLD};
use sample_legacy_token::{SampleLegacyToken, SampleLegacyTokenClient};
use soroban_sdk::{
    map,
    testutils::{storage::Instance as _, Address as _, Events as _, MockAuth, MockAuthInvoke, MuxedAddress as _},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, Event, IntoVal, MuxedAddress, Symbol, Val,
};
use std::vec::Vec;
use tokens::{draining::DrainingToken, fee::FeeToken, reentrant::ReentrantToken, stuck::StuckToken};

// Test vectors of SEP-23. The last one has id 2^63, which a signed 64-bit integer cannot hold.
const ACCOUNT: &str = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const MUXED_ACCOUNT: &str = "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAACJUQ";
const CONTRACT: &str = "CA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUWDA";
const MUXED_CONTRACT: &str = "WA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAACWJY";

const FUNDS: i128 = 1_000_000_000;

struct Setup {
    env: Env,
    router: Address,
    /// A sample token of which `payer` holds `FUNDS`.
    token: Address,
    payer: Address,
}

impl Setup {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        let router = env.register(Router, ());
        let token = env.register(SampleLegacyToken, ());
        let payer = Address::generate(&env);
        SampleLegacyTokenClient::new(&env, &token).mint(&payer, &FUNDS);
        Setup { env, router, token, payer }
    }

    fn client(&self) -> RouterClient<'_> {
        RouterClient::new(&self.env, &self.router)
    }

    fn balance(&self, token: &Address, id: &Address) -> i128 {
        TokenClient::new(&self.env, token).balance(id)
    }

    /// The `routed` events of the last call, compared as XDR.
    fn assert_routed(&self, expected: &[Routed]) {
        let expected: Vec<_> = expected.iter().map(|event| event.to_xdr(&self.env, &self.router)).collect();
        assert_eq!(self.env.events().all().filter_by_contract(&self.router), expected);
    }

    fn fee_token(&self) -> Address {
        self.env.register(FeeToken, (&self.token, Address::generate(&self.env)))
    }
}

#[test]
fn rejects_plain_destination() {
    let s = Setup::new();
    for plain in [ACCOUNT, CONTRACT] {
        let dest = Address::from_str(&s.env, plain);
        assert_eq!(s.client().try_pay(&s.token, &s.payer, &dest, &10), Err(Ok(Error::NotMuxed)));
        assert_eq!(s.balance(&s.token, &dest), 0);
    }
}

#[test]
fn rejects_zero_and_negative_amount() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    // This token takes any amount, so the refusal can only come from the router.
    let token = s.env.register(StuckToken, ());
    for amount in [0, -1, i128::MIN] {
        assert_eq!(s.client().try_pay(&token, &s.payer, &to, &amount), Err(Ok(Error::NonPositiveAmount)));
    }
    assert_eq!(s.client().pay(&s.token, &s.payer, &to, &1), 1);
}

#[test]
fn rejects_itself_as_destination() {
    let s = Setup::new();
    let to = MuxedAddress::new(s.router.clone(), 1);
    assert_eq!(s.client().try_pay(&s.token, &s.payer, &to, &10), Err(Ok(Error::RouterIsDestination)));
    assert_eq!(s.balance(&s.token, &s.router), 0);
}

#[test]
fn reverts_when_token_moves_nothing() {
    let s = Setup::new();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let draining = s.env.register(DrainingToken, ());
    for token in [s.env.register(StuckToken, ()), draining.clone()] {
        assert_eq!(s.client().try_pay(&token, &s.payer, &to, &10), Err(Ok(Error::NothingReceived)));
        s.assert_routed(&[]);
    }
    // The failed payment is undone as a whole, including what the token wrote.
    assert_eq!(s.balance(&draining, &to.address()), 1_000);
    // Paying oneself changes no balance either.
    let own = MuxedAddress::new(s.payer.clone(), 1);
    assert_eq!(s.client().try_pay(&s.token, &s.payer, &own, &10), Err(Ok(Error::NothingReceived)));
}

#[test]
fn reports_measured_amount_for_fee_token() {
    let s = Setup::new();
    let token = s.fee_token();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    // The second payment shows that the growth is reported, not the balance.
    for (amount, received) in [(1_000, 900), (50, 45)] {
        assert_eq!(s.client().pay(&token, &s.payer, &to, &amount), received);
        s.assert_routed(&[Routed {
            dest: to.address(),
            token: token.clone(),
            from: s.payer.clone(),
            amount: received,
            to_muxed_id: 1 << 63,
        }]);
    }
    assert_eq!(s.balance(&token, &to.address()), 945);
}

#[test]
fn blocks_reentrancy_from_token() {
    let s = Setup::new();
    // Without this, the inner call would already fail for lack of authorization.
    s.env.mock_all_auths_allowing_non_root_auth();
    let to = MuxedAddress::from_str(&s.env, MUXED_CONTRACT);
    let token_calling = |router: &Address| s.env.register(ReentrantToken, (&s.token, router, &to));

    assert!(s.client().try_pay(&token_calling(&s.router), &s.payer, &to, &10).is_err());
    assert_eq!(s.balance(&s.token, &s.payer), FUNDS);
    assert_eq!(s.balance(&s.token, &to.address()), 0);

    // The same token gets through when it calls a different router, so it was the second entry that failed.
    let other = s.env.register(Router, ());
    assert_eq!(s.client().pay(&token_calling(&other), &s.payer, &to, &10), 20);
}

#[test]
fn auth_is_bound_to_destination_and_amount() {
    let s = Setup::new();
    let base = Address::from_str(&s.env, CONTRACT);
    let to = MuxedAddress::new(base.clone(), 7);
    let amount = 100_i128;
    // `payer` signs one payment: 100 to id 7, and the transfer that follows from it.
    let pay = (&s.token, &s.payer, &to, amount).into_val(&s.env);
    let transfer = MockAuthInvoke {
        contract: &s.token,
        fn_name: "transfer",
        args: (&s.payer, &base, amount).into_val(&s.env),
        sub_invokes: &[],
    };
    let sign = |sub_invokes: &[MockAuthInvoke]| {
        let invoke = MockAuthInvoke { contract: &s.router, fn_name: "pay", args: pay, sub_invokes };
        s.env.mock_auths(&[MockAuth { address: &s.payer, invoke: &invoke }]);
    };
    sign(&[transfer]);

    let another_id = MuxedAddress::new(base.clone(), 8);
    let another_base = MuxedAddress::new(Address::generate(&s.env), 7);
    let another_token = s.env.register(SampleLegacyToken, ());
    for (token, to, amount) in [
        (&s.token, &another_id, amount),
        (&s.token, &another_base, amount),
        (&s.token, &to, amount + 1),
        (&another_token, &to, amount),
    ] {
        // Refused by the host, not by an error of the router.
        assert!(matches!(s.client().try_pay(token, &s.payer, to, &amount), Err(Err(_))));
    }
    assert_eq!(s.balance(&s.token, &s.payer), FUNDS);

    assert_eq!(s.client().pay(&s.token, &s.payer, &to, &amount), amount);
    assert_eq!(s.balance(&s.token, &base), amount);
}

#[test]
fn never_holds_funds() {
    let s = Setup::new();
    let issuer = Address::generate(&s.env);
    let sac = s.env.register_stellar_asset_contract_v2(issuer).address();
    StellarAssetClient::new(&s.env, &sac).mint(&s.payer, &FUNDS);
    let tokens = [s.token.clone(), s.fee_token(), sac];
    let bases = [Address::generate(&s.env), Address::generate(&s.env), s.router.clone()];

    let mut random = Random(0x5749_5241);
    // Growth reported per token and base address.
    let mut reported = [[0_i128; 3]; 3];
    let (mut paid, mut refused) = (0, 0);
    for _ in 0..200 {
        let (t, b) = (random.below(3) as usize, random.below(3) as usize);
        let to = MuxedAddress::new(bases[b].clone(), random.next());
        let amount = random.below(10_000) as i128 - 1_000;
        match s.client().try_pay(&tokens[t], &s.payer, &to, &amount) {
            Ok(received) => {
                let received = received.unwrap();
                s.assert_routed(&[Routed {
                    dest: bases[b].clone(),
                    token: tokens[t].clone(),
                    from: s.payer.clone(),
                    amount: received,
                    to_muxed_id: to.id().unwrap(),
                }]);
                reported[t][b] += received;
                paid += 1;
            }
            Err(error) => {
                assert!(amount <= 0 || bases[b] == s.router, "refused {amount}: {error:?}");
                refused += 1;
            }
        }
        for token in &tokens {
            assert_eq!(s.balance(token, &s.router), 0);
        }
    }
    assert!(paid > 50 && refused > 50, "{paid} paid, {refused} refused");

    // The fee token keeps its balances in the sample token, so those two add up in one ledger.
    for b in 0..2 {
        assert_eq!(s.balance(&tokens[0], &bases[b]), reported[0][b] + reported[1][b]);
        assert_eq!(s.balance(&tokens[2], &bases[b]), reported[2][b]);
    }
}

#[test]
fn works_for_muxed_account_and_muxed_contract() {
    let s = Setup::new();
    for (muxed, base, id) in [(MUXED_ACCOUNT, ACCOUNT, 0_u64), (MUXED_CONTRACT, CONTRACT, 1 << 63)] {
        let dest = Address::from_str(&s.env, base);
        let to = MuxedAddress::from_str(&s.env, muxed);
        assert_eq!(s.client().pay(&s.token, &s.payer, &to, &25), 25);

        // Written out by hand, because this is the format a recipient's indexer reads.
        let topics: soroban_sdk::Vec<Val> =
            (Symbol::new(&s.env, "routed"), dest.clone(), s.token.clone()).into_val(&s.env);
        let data = map![
            &s.env,
            (Symbol::new(&s.env, "amount"), 25_i128.into_val(&s.env)),
            (Symbol::new(&s.env, "from"), s.payer.to_val()),
            (Symbol::new(&s.env, "to_muxed_id"), id.into_val(&s.env)),
        ];
        assert_eq!(
            s.env.events().all().filter_by_contract(&s.router),
            vec![&s.env, (s.router.clone(), topics, data.into_val(&s.env))]
        );
        assert_eq!(s.balance(&s.token, &dest), 25);
    }
}

#[test]
fn a_payment_extends_the_life_of_the_router() {
    let s = Setup::new();
    let ttl = || s.env.as_contract(&s.router, || s.env.storage().instance().get_ttl());
    assert!(ttl() < TTL_THRESHOLD);
    s.client().pay(&s.token, &s.payer, MuxedAddress::from_str(&s.env, MUXED_CONTRACT), &1);
    assert_eq!(ttl(), TTL_EXTEND_TO);
}

/// xorshift64: the same sequence on every run.
struct Random(u64);

impl Random {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }

    fn below(&mut self, limit: u64) -> u64 {
        self.next() % limit
    }
}
