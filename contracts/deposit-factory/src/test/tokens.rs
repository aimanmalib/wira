//! Tokens that behave in ways the factory has to survive. Only compiled for tests.

/// Keeps a fee of 10 percent of every transfer.
pub mod fee {
    use soroban_sdk::{contract, contractimpl, Address, Env};

    #[contract]
    pub struct FeeToken;

    #[contractimpl]
    impl FeeToken {
        pub fn __constructor(env: Env, holder: Address, funds: i128) {
            env.storage().persistent().set(&holder, &funds);
        }

        pub fn balance(env: Env, id: Address) -> i128 {
            env.storage().persistent().get(&id).unwrap_or(0)
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            from.require_auth();
            let left = Self::balance(env.clone(), from.clone()) - amount;
            assert!(left >= 0);
            env.storage().persistent().set(&from, &left);
            let grown = Self::balance(env.clone(), to.clone()) + amount - amount / 10;
            env.storage().persistent().set(&to, &grown);
        }
    }
}

/// Accepts every transfer and moves nothing.
pub mod stuck {
    use soroban_sdk::{contract, contractimpl, Address, Env};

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
}

/// Calls `sweep` of a factory again while it is asked to move money.
pub mod reentrant {
    use crate::DepositFactoryClient;
    use sample_legacy_token::SampleLegacyTokenClient;
    use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, MuxedAddress, Symbol};

    const LEDGER: Symbol = symbol_short!("LEDGER");
    const FACTORY: Symbol = symbol_short!("FACTORY");
    const TO: Symbol = symbol_short!("TO");

    #[contract]
    pub struct ReentrantToken;

    #[contractimpl]
    impl ReentrantToken {
        pub fn __constructor(env: Env, ledger: Address, factory: Address, to: MuxedAddress) {
            env.storage().instance().set(&LEDGER, &ledger);
            env.storage().instance().set(&FACTORY, &factory);
            env.storage().instance().set(&TO, &to);
        }

        pub fn balance(env: Env, id: Address) -> i128 {
            ledger(&env).balance(&id)
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            from.require_auth();
            let factory: Address = env.storage().instance().get(&FACTORY).unwrap();
            let again: MuxedAddress = env.storage().instance().get(&TO).unwrap();
            DepositFactoryClient::new(&env, &factory).sweep(&env.storage().instance().get(&LEDGER).unwrap(), &again);
            ledger(&env).transfer(&from, &to, &amount);
        }
    }

    fn ledger(env: &Env) -> SampleLegacyTokenClient<'_> {
        SampleLegacyTokenClient::new(env, &env.storage().instance().get(&LEDGER).unwrap())
    }
}
