//! Runs the contracts of this repository against the code and the state of the mainnet tokens in `atlas/mainnet.json`.
//!
//! The host asks for ledger entries one at a time and gets them from public RPC. The payer's signature is assumed and
//! everything else is real. Nothing is signed and nothing is sent: this is a test, not a record of payments.
//!
//! `npm run fork` prints a line per token and saves the result in the file that `WIRA_ROUTES` names. With
//! `WIRA_TOKEN=<contract>` it runs that token alone and saves nothing.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use soroban_sdk::{
    testutils::{
        EnvTestConfig, Events as _, HostError, LedgerInfo, MuxedAddress as _, SnapshotSource, SnapshotSourceInput,
    },
    xdr::{
        ContractEventBody, LedgerEntry, LedgerEntryData, LedgerEntryExt, LedgerKey, Limits, ReadXdr, ScVal, WriteXdr,
    },
    Address, Bytes, Env, IntoVal, MuxedAddress, String as SorobanString, Symbol, Val,
};
use std::{cell::RefCell, collections::HashMap, rc::Rc, time::Duration};

const RPC: [&str; 3] = [
    "https://mainnet.sorobanrpc.com",
    "https://rpc.lightsail.network",
    "https://soroban-rpc.mainnet.stellar.gateway.fm",
];
const NETWORK: &str = "Public Global Stellar Network ; September 2015";
const ATLAS: &str = include_str!("../../../atlas/mainnet.json");
const ROUTER: &[u8] = include_bytes!("../../../fixtures/own-wasm/router.wasm");
const DEPOSIT: &[u8] = include_bytes!("../../../fixtures/own-wasm/deposit.wasm");
const FACTORY: &[u8] = include_bytes!("../../../fixtures/own-wasm/deposit_factory.wasm");
const TWIN: &[u8] = include_bytes!("../../../fixtures/own-wasm/twin.wasm");
const TWINS: &[u8] = include_bytes!("../../../fixtures/own-wasm/twin_factory.wasm");
/// Public endpoints are shared, so two tokens at a time.
const THREADS: usize = 2;
/// The symbol `transfer` as XDR, which is how `getEvents` filters.
const TRANSFER: &str = "AAAADwAAAAh0cmFuc2Zlcg==";
/// Where to look for another holder: in the last ledgers, and at most this many addresses.
const HOLDER_WINDOW: u32 = 9_000;
const HOLDERS: usize = 25;
const ID: u64 = 4_815_162_342;

/// What one way to pay gave.
struct Outcome {
    /// The balance of the recipient grew.
    arrived: bool,
    /// An event of the call holds the id.
    named: bool,
    error: Option<String>,
}

impl Outcome {
    fn credited(&self) -> bool {
        self.arrived && self.named
    }

    fn json(&self) -> Value {
        json!({ "arrived": self.arrived, "named": self.named, "error": self.error })
    }
}

#[test]
fn each_token_of_the_atlas() {
    let atlas: Value = serde_json::from_str(ATLAS).unwrap();
    let only = std::env::var("WIRA_TOKEN").ok().filter(|contract| !contract.is_empty());
    let tokens: Vec<&Value> = atlas["tokens"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|token| {
            token["kind"] == "custom" && only.as_deref().is_none_or(|contract| token["contract"] == contract)
        })
        .collect();
    assert!(!tokens.is_empty(), "no such token in the atlas");
    let ledger = rpc("getLatestLedger", json!({}))["sequence"].as_u64().unwrap() as u32;

    let measured: Vec<Value> = std::thread::scope(|scope| {
        let threads: Vec<_> = tokens
            .chunks(tokens.len().div_ceil(THREADS))
            .map(|part| scope.spawn(move || part.iter().map(|token| measure(token, ledger)).collect::<Vec<_>>()))
            .collect();
        threads.into_iter().flat_map(|thread| thread.join().unwrap()).collect()
    });

    let count = |route: &str| measured.iter().filter(|token| token["route"] == route).count();
    let totals = json!({
        "tokens": measured.len(), "direct": count("direct"), "deposit": count("deposit"), "router": count("router"),
        "none": count("none"),
    });
    println!("ledger {ledger}: {totals}");
    // The saved file always covers the whole atlas.
    if only.is_some() {
        return;
    }
    if let Ok(file) = std::env::var("WIRA_ROUTES") {
        let wasm = json!({
            "router": sha256(ROUTER), "deposit": sha256(DEPOSIT), "deposit_factory": sha256(FACTORY),
            "twin": sha256(TWIN), "twin_factory": sha256(TWINS),
        });
        let saved =
            json!({ "network": "mainnet", "ledger": ledger, "wasm": wasm, "totals": totals, "tokens": measured });
        std::fs::write(file, serde_json::to_string_pretty(&saved).unwrap() + "\n").unwrap();
    }
}

/// Pays one unit of the token in four ways, each to the same recipient, and then through its twin to a W and an M address.
fn measure(token: &Value, ledger: u32) -> Value {
    let text = |value: &Value| value.as_str().unwrap().to_owned();
    let (env, reads) = mainnet(ledger);
    let contract = address(&env, &text(&token["contract"]));
    let base = address(&env, &text(&token["dynamic"]["contract_dest"]["to"]));
    let account = address(&env, &text(&token["dynamic"]["account_dest"]["to"]));
    let holder = payer(&env, &contract, token, &[&base, &account], ledger);
    let to = MuxedAddress::new(base.clone(), ID);
    let arrives = |emitter: &Address, pay: &dyn Fn() -> Result<(), String>| {
        let before = balance(&env, &contract, &base);
        let error = pay().err();
        let named = error.is_none() && names_id(&env, emitter);
        Outcome { arrived: balance(&env, &contract, &base) > before, named, error }
    };

    let plain = arrives(&contract, &|| transfer(&env, &contract, &holder, base.to_val()));
    let muxed = arrives(&contract, &|| transfer(&env, &contract, &holder, to.to_val()));

    let router = env.register(ROUTER, ());
    let pay = (contract.clone(), holder.clone(), to.clone(), 1_i128);
    let router = arrives(&router, &|| call(&env, &router, "pay", pay.clone().into_val(&env)));

    let wasm = env.deployer().upload_contract_wasm(Bytes::from_slice(&env, DEPOSIT));
    let factory = env.register(FACTORY, (wasm,));
    let deposit: Address =
        env.invoke_contract(&factory, &Symbol::new(&env, "address_of"), (to.clone(),).into_val(&env));
    let deposit = arrives(&factory, &|| {
        transfer(&env, &contract, &holder, deposit.to_val()).map_err(|error| format!("payment: {error}"))?;
        // From here on nobody signs. The token has to accept the word of the deposit contract itself.
        env.set_auths(&[]);
        call(&env, &factory, "sweep", (contract.clone(), to.clone()).into_val(&env))
            .map_err(|error| format!("sweep: {error}"))
    });

    env.mock_all_auths();
    let wasm = env.deployer().upload_contract_wasm(Bytes::from_slice(&env, TWIN));
    let twins = env.register(TWINS, (wasm,));
    let twin_of = |function: &str| -> Address {
        env.invoke_contract(&twins, &Symbol::new(&env, function), (contract.clone(),).into_val(&env))
    };
    let twin = twin_of("twin_of");
    let through_twin = |to: &MuxedAddress| {
        let before = balance(&env, &contract, &to.address());
        let error = call(&env, &twins, "open", (contract.clone(),).into_val(&env))
            .map_err(|error| format!("open: {error}"))
            .and_then(|()| transfer(&env, &twin, &holder, to.to_val()))
            .err();
        let named = error.is_none() && names_id(&env, &twin);
        Outcome { arrived: balance(&env, &contract, &to.address()) > before, named, error }
    };
    let twin_w = through_twin(&to);
    let twin_m = through_twin(&MuxedAddress::new(account.clone(), ID));
    if twin_w.credited() {
        // One balance and not two: the twin reads it from the token.
        assert_eq!(balance(&env, &twin, &base), balance(&env, &contract, &base));
    }
    println!(
        "  twin {:<11} W {} M {} {}",
        token["symbol"].as_str().unwrap_or("?"),
        twin_w.credited(),
        twin_m.credited(),
        twin_w.error.clone().or(twin_m.error.clone()).unwrap_or_default()
    );

    // The host has to agree with what the atlas found by simulation on a real node.
    if token["basis"]["w"] == "simulation" {
        let verdict = &token["verdict"]["w"];
        assert_eq!(muxed.arrived, verdict != "rejects", "{} is not what the atlas says", token["contract"]);
        assert_eq!(muxed.named, verdict == "tags_id", "{} is not what the atlas says", token["contract"]);
    }
    let route = match () {
        _ if muxed.credited() => "direct",
        _ if deposit.credited() => "deposit",
        _ if router.credited() => "router",
        _ => "none",
    };
    println!(
        "{:<11} {} {route:<8} {} reads",
        token["symbol"].as_str().unwrap_or("?"),
        token["contract"].as_str().unwrap(),
        reads.count()
    );
    json!({
        "contract": token["contract"], "symbol": token["symbol"], "route": route, "plain": plain.json(),
        "muxed": muxed.json(), "deposit": deposit.json(), "router": router.json(),
        "twin_w": twin_w.json(), "twin_m": twin_m.json(),
    })
}

/// The address that pays. The holder that the atlas used may have spent its balance since. Then it is an address from
/// the latest transfers that still has some.
fn payer(env: &Env, token: &Address, saved: &Value, except: &[&Address], ledger: u32) -> Address {
    let first = address(env, saved["dynamic"]["holder"].as_str().unwrap());
    let holds = |who: &Address| {
        let (name, args) = (Symbol::new(env, "balance"), (who.clone(),).into_val(env));
        let answer = env.try_invoke_contract::<i128, soroban_sdk::Error>(token, &name, args);
        matches!(answer, Ok(Ok(amount)) if amount > 0)
    };
    if holds(&first) {
        return first;
    }
    let filter =
        json!({ "type": "contract", "contractIds": [saved["contract"]], "topics": [[TRANSFER, "*", "*", "**"]] });
    let query = json!({
        "startLedger": ledger - HOLDER_WINDOW, "filters": [filter], "pagination": { "limit": 1000 },
        "xdrFormat": "json",
    });
    let events = rpc("getEvents", query);
    let mut seen = Vec::new();
    for event in events["events"].as_array().unwrap().iter().rev() {
        for topic in event["topicJson"].as_array().unwrap()[1..3].iter().rev() {
            let Some(text) = topic["address"].as_str().filter(|text| !seen.contains(text)) else { continue };
            seen.push(text);
            let who = address(env, text);
            if seen.len() <= HOLDERS && !except.contains(&&who) && holds(&who) {
                println!("  {}: the saved holder is empty, {text} pays", saved["symbol"].as_str().unwrap_or("?"));
                return who;
            }
        }
    }
    first
}

fn call(env: &Env, contract: &Address, function: &str, args: soroban_sdk::Vec<Val>) -> Result<(), String> {
    match env.try_invoke_contract::<Val, soroban_sdk::Error>(contract, &Symbol::new(env, function), args) {
        Ok(_) => Ok(()),
        Err(Ok(error)) => Err(format!("{error:?}")),
        Err(Err(error)) => Err(format!("{error:?}")),
    }
}

fn transfer(env: &Env, token: &Address, from: &Address, to: Val) -> Result<(), String> {
    call(env, token, "transfer", (from.clone(), to, 1_i128).into_val(env))
}

fn balance(env: &Env, token: &Address, holder: &Address) -> i128 {
    env.invoke_contract(token, &Symbol::new(env, "balance"), (holder.clone(),).into_val(env))
}

fn address(env: &Env, text: &str) -> Address {
    Address::from_string(&SorobanString::from_str(env, text))
}

fn names_id(env: &Env, emitter: &Address) -> bool {
    let key = ScVal::Symbol("to_muxed_id".try_into().unwrap());
    env.events().all().filter_by_contract(emitter).events().iter().any(|event| {
        let ContractEventBody::V0(body) = &event.body;
        matches!(&body.data, ScVal::Map(Some(map)) if map.iter().any(|e| e.key == key && e.val == ScVal::U64(ID)))
    })
}

fn sha256(bytes: &[u8]) -> String {
    let env = Env::default();
    let hash = env.crypto().sha256(&Bytes::from_slice(&env, bytes)).to_array();
    hash.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// An environment on top of mainnet as it is at `ledger`.
fn mainnet(ledger: u32) -> (Env, Rc<Mainnet>) {
    let scratch = Env::default();
    let network_id = scratch.crypto().sha256(&Bytes::from_slice(&scratch, NETWORK.as_bytes())).to_array();
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs();
    let source = Rc::new(Mainnet::default());
    let ledger_info = LedgerInfo {
        protocol_version: 30,
        sequence_number: ledger,
        timestamp: now,
        network_id,
        base_reserve: 5_000_000,
        min_temp_entry_ttl: 17_280,
        min_persistent_entry_ttl: 2_073_600,
        max_entry_ttl: 3_110_400,
    };
    let input = SnapshotSourceInput { source: source.clone(), ledger_info: Some(ledger_info), snapshot: None };
    let mut env = Env::from_ledger_snapshot(input);
    env.set_config(EnvTestConfig { capture_snapshot_at_drop: false });
    env.cost_estimate().budget().reset_unlimited();
    env.mock_all_auths();
    (env, source)
}

type Entry = Option<(Rc<LedgerEntry>, Option<u32>)>;

#[derive(Default)]
struct Mainnet {
    read: RefCell<HashMap<Vec<u8>, Entry>>,
}

impl Mainnet {
    fn count(&self) -> usize {
        self.read.borrow().len()
    }
}

impl SnapshotSource for Mainnet {
    fn get(&self, key: &Rc<LedgerKey>) -> Result<Entry, HostError> {
        let raw = key.to_xdr(Limits::none()).unwrap();
        if let Some(entry) = self.read.borrow().get(&raw) {
            return Ok(entry.clone());
        }
        let answer = rpc("getLedgerEntries", json!({ "keys": [STANDARD.encode(&raw)] }));
        let entry = answer["entries"].as_array().and_then(|entries| entries.first()).map(|entry| {
            let xdr = STANDARD.decode(entry["xdr"].as_str().unwrap()).unwrap();
            let data = LedgerEntryData::from_xdr(xdr, Limits::none()).unwrap();
            let last_modified_ledger_seq = entry["lastModifiedLedgerSeq"].as_u64().unwrap_or(0) as u32;
            let live_until = entry["liveUntilLedgerSeq"].as_u64().map(|ledger| ledger as u32);
            (Rc::new(LedgerEntry { last_modified_ledger_seq, data, ext: LedgerEntryExt::V0 }), live_until)
        });
        self.read.borrow_mut().insert(raw, entry.clone());
        Ok(entry)
    }
}

/// Asks the endpoints in turn until one gives a result.
fn rpc(method: &str, params: Value) -> Value {
    let body = json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params }).to_string();
    let mut last = String::new();
    for attempt in 0..12 {
        let request = ureq::post(RPC[attempt % RPC.len()])
            .set("Content-Type", "application/json")
            .timeout(Duration::from_secs(20));
        match request.send_string(&body) {
            Ok(response) => {
                let answer: Value = serde_json::from_str(&response.into_string().unwrap()).unwrap_or_default();
                if answer["result"].is_object() {
                    return answer["result"].clone();
                }
                last = answer.to_string();
            }
            Err(error) => last = error.to_string(),
        }
        std::thread::sleep(Duration::from_millis(400 * (attempt as u64 + 1)));
    }
    panic!("no endpoint answered {method}: {last}");
}
