// tests/d1_and_regression.test.js
// Regression tests for the Dec 2026 forensic debug round:
// - BTC multi-input empty prev_out.addr must not overwrite valid from_address
// - Duplicate whale insert must not trigger recentWhalesFromWallet D1 scans
// - /intel?view=<invalid> must reject 400 before touching KV (KV write DoS)
// - /health and /leaderboard public endpoints on bot worker
// - Malformed URI encoding on /wallet/:addr returns 400 (not 500)
// - wallet_labels/exchanges.json contains only valid addresses (no BIP-173 test vector)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { extractCandidatesBTC, scanChain } from "../src/scanner.js";
import { fetchHandler } from "../src/bot.js";
import { clearD1SafeMode } from "../src/worker-utils.js";

const MARKET = {
  btc: { price: 80_000, change_24h: 0 },
  eth: { price: 3_000, change_24h: 0 },
  sol: { price: 150, change_24h: 0 },
  usdt: { price: 1 }, usdc: { price: 1 },
};

test("extractCandidatesBTC keeps valid from_address when a larger input lacks prev_out.addr", () => {
  const block = {
    height: 970000,
    time: 1_798_000_000,
    tx: [
      {
        hash: "taproot-mix-1",
        inputs: [
          { prev_out: { addr: "bc1qvalid1111111111111111111111111111", value: 1_000_000_000 } }, // 10 BTC
          { prev_out: { addr: "", value: 50_000_000_000 } }, // 500 BTC missing addr (e.g. non-standard/taproot)
        ],
        out: [
          { addr: "bc1qrecip2222222222222222222222222222", value: 51_000_000_000 },
        ],
      },
    ],
  };
  const out = extractCandidatesBTC(block, MARKET);
  assert.equal(out.length, 1);
  assert.equal(out[0].from_address, "bc1qvalid1111111111111111111111111111");
  assert.equal(out[0].to_address, "bc1qrecip2222222222222222222222222222");
});

test("scanChain does NOT query recentWhalesFromWallet on duplicate whales (D1 quota protection)", async () => {
  let recentReads = 0;
  const seen = new Set(["btc|dup-tx-1|BTC"]);
  const env = {
    DB: {
      prepare(sql) {
        return {
          _b: [],
          bind(...a) { this._b = a; return this; },
          first() {
            if (sql.includes("FROM scanner_state")) return { last_block: 100, total_whales: 0, errors: 0, tx_offset: 0 };
            if (sql.includes("SELECT id FROM whales")) return { id: 1 };
            return null;
          },
          all() {
            if (sql.includes("FROM wallets")) return { results: [] };
            if (sql.includes("SELECT detected_at FROM whales")) {
              recentReads++;
              return { results: [] };
            }
            return { results: [] };
          },
          run() {
            if (sql.includes("INSERT OR IGNORE INTO whales")) {
              const key = `${this._b[0]}|${this._b[1]}|${this._b[5]}`;
              if (seen.has(key)) return { success: true, meta: { changes: 0 } };
              seen.add(key);
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 1 } };
          },
        };
      },
    },
    ANALYSTQ: { sent: [], async send(m) { this.sent.push(m); } },
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (u) => {
    const s = String(u);
    if (s.includes("blockstream.info")) throw new Error("skip");
    if (s.includes("latestblock")) return { ok: true, json: async () => ({ height: 103 }), text: async () => "" };
    if (s.includes("rawblock/101")) {
      return {
        ok: true,
        json: async () => ({
          height: 101, time: 1798000000,
          tx: [{
            hash: "dup-tx-1",
            inputs: [{ prev_out: { addr: "1WhaleSender1111111111111111111", value: 10_000_000_000 } }],
            out: [{ addr: "1WhaleRecip22222222222222222222", value: 10_000_000_000 }],
          }],
        }),
      };
    }
    return { ok: true, json: async () => ({ height: 102, time: 1798000000, tx: [] }) };
  };
  try {
    await scanChain(env, "btc", MARKET);
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.equal(recentReads, 0, "duplicate whale must trigger 0 recentWhalesFromWallet reads");
});

test("bot /intel rejects unknown views with 400 before writing KV", async () => {
  await clearD1SafeMode({});
  let kvPuts = 0;
  const env = {
    KV: {
      async get() { return null; },
      async put() { kvPuts++; },
    },
    DB: { prepare() { throw new Error("DB must not be touched for invalid view"); } },
  };
  const req = new Request("https://example.com/intel?view=random_dos_key_12345", {
    headers: { "cf-connecting-ip": "1.2.3.4" },
  });
  const res = await fetchHandler(req, env, null);
  assert.equal(res.status, 400);
  assert.equal(kvPuts, 0);
});

test("bot /health, /leaderboard, and malformed /wallet/%ZZ return expected statuses", async () => {
  await clearD1SafeMode({});
  const kv = new Map([
    ["market_cache", JSON.stringify({ btc: { price: 50000 }, eth: { price: 2000 }, fear_greed: 25, updated_at: 12345 })],
    ["leaderboard", JSON.stringify({ total: 5, by_horizon: { "24h": { n: 5, hits: 3, acc: 0.6 } } })],
  ]);
  const env = {
    KV: { async get(k) { return kv.get(k) ?? null; }, async put(k, v) { kv.set(k, v); } },
    DB: { prepare() { throw new Error("DB not expected"); } },
  };
  const rHealth = await fetchHandler(new Request("https://example.com/health"), env, null);
  assert.equal(rHealth.status, 200);
  const jHealth = await rHealth.json();
  assert.equal(jHealth.ok, true);
  assert.equal(jHealth.btc_price, 50000);

  const rLb = await fetchHandler(new Request("https://example.com/leaderboard"), env, null);
  assert.equal(rLb.status, 200);
  const jLb = await rLb.json();
  assert.equal(jLb.ok, true);
  assert.equal(jLb.total, 5);

  const rBad = await fetchHandler(new Request("https://example.com/wallet/%E0%A4%A", {
    headers: { "cf-connecting-ip": "5.6.7.8" },
  }), env, null);
  assert.equal(rBad.status, 400);
});

test("wallet_labels/exchanges.json has valid address formats and zero BIP-173 test vectors", () => {
  const file = path.join(process.cwd(), "wallet_labels", "exchanges.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [chain, list] of Object.entries(data)) {
    if (chain.startsWith("_")) continue;
    assert.ok(Array.isArray(list), `${chain} must be an array`);
    for (const item of list) {
      const a = String(item.address || "");
      assert.ok(!a.includes("zarvary"), `BIP-173 spec test vector found: ${a}`);
      if (chain === "eth" || chain === "bsc" || chain === "base") {
        assert.match(a, /^0x[0-9a-fA-F]{40}$/, `invalid EVM addr on ${chain}: ${a}`);
      } else if (chain === "btc") {
        assert.match(a, /^(bc1[a-z0-9]{25,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/, `invalid BTC addr: ${a}`);
      } else if (chain === "tron") {
        assert.match(a, /^T[1-9A-HJ-NP-Za-km-z]{33}$/, `invalid TRON addr: ${a}`);
      } else if (chain === "solana") {
        assert.match(a, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/, `invalid SOL addr: ${a}`);
      }
    }
  }
});
