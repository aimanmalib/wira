//! Tokens that behave in ways the router has to survive. Only compiled for tests.

/// Keeps a fee of 10 percent of every transfer.
pub mod fee {
    use sample_legacy_token::SampleLegacyTokenClient;
    use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, Symbol};

    const LEDGER: Symbol = symbol_short!("LEDGER");
    const FEES: Symbol = symbol_short!("FEES");

    #[contract]
    pub struct FeeToken;

    #[contractimpl]
    impl FeeToken {
        /// Balances live in a sample token, and the fee goes to `fees`.
        pub fn __constructor(env: Env, ledger: Address, fees: Address) {
            env.storage().instance().set(&LEDGER, &ledger);
            env.storage().instance().set(&FEES, &fees);
        }

        pub fn balance(env: Env, id: Address) -> i128 {
            ledger(&env).balance(&id)
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            from.require_auth();
            let fees: Address = env.storage().instance().get(&FEES).unwrap();
            let fee = amount / 10;
            ledger(&env).transfer(&from, &to, &(amount - fee));
            if fee > 0 {
                ledger(&env).transfer(&from, &fees, &fee);
            }
        }
    }

    fn ledger(env: &Env) -> SampleLegacyTokenClient<'_> {
        SampleLegacyTokenClient::new(env, &env.storage().instance().get(&LEDGER).unwrap())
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

/// Lowers the balance of the recipient instead of raising it.
pub mod draining {
    use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, Symbol};

    const BALANCE: Symbol = symbol_short!("BALANCE");

    #[contract]
    pub struct DrainingToken;

    #[contractimpl]
    impl DrainingToken {
        pub fn balance(env: Env, _id: Address) -> i128 {
            env.storage().instance().get(&BALANCE).unwrap_or(1_000)
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            from.require_auth();
            let left = Self::balance(env.clone(), to) - amount;
            env.storage().instance().set(&BALANCE, &left);
        }
    }
}

/// Calls a router, with another token, in the middle of its own transfer.
pub mod reentrant {
    use crate::RouterClient;
    use sample_legacy_token::SampleLegacyTokenClient;
    use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, MuxedAddress, Symbol};

    const LEDGER: Symbol = symbol_short!("LEDGER");
    const ROUTER: Symbol = symbol_short!("ROUTER");
    const TO: Symbol = symbol_short!("TO");

    #[contract]
    pub struct ReentrantToken;

    #[contractimpl]
    impl ReentrantToken {
        pub fn __constructor(env: Env, ledger: Address, router: Address, to: MuxedAddress) {
            env.storage().instance().set(&LEDGER, &ledger);
            env.storage().instance().set(&ROUTER, &router);
            env.storage().instance().set(&TO, &to);
        }

        pub fn balance(env: Env, id: Address) -> i128 {
            SampleLegacyTokenClient::new(&env, &get(&env, &LEDGER)).balance(&id)
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            from.require_auth();
            let ledger = get(&env, &LEDGER);
            SampleLegacyTokenClient::new(&env, &ledger).transfer(&from, &to, &amount);
            let inner: MuxedAddress = env.storage().instance().get(&TO).unwrap();
            RouterClient::new(&env, &get(&env, &ROUTER)).pay(&ledger, &from, &inner, &amount);
        }
    }

    fn get(env: &Env, key: &Symbol) -> Address {
        env.storage().instance().get(key).unwrap()
    }
}
