//! Demo recipient for testnet. It only provides a contract address to put behind W addresses, the way an exchange
//! gives every customer an id on one deposit address. It cannot move what it receives.
#![no_std]

use soroban_sdk::{contract, contractimpl, Env};

#[contract]
pub struct OmnibusDemo;

#[contractimpl]
impl OmnibusDemo {
    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn has_a_version() {
        let env = Env::default();
        assert_eq!(OmnibusDemoClient::new(&env, &env.register(OmnibusDemo, ())).version(), 1);
    }
}
