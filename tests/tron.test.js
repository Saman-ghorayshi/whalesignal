// tests/tron.test.js — TRON (USDT) scanner: parsing + live API.
import { test } from "node:test";
import * as assert from "node:assert/strict";
import { extractCandidatesTRON, fetchTronEvents } from "../src/scanner.js";
import { tronHexToBase58 } from "../src/worker-utils.js";

test("tronHexToBase58 converts TronGrid 0x hex addresses to canonical Base58Check T-addresses", () => {
  assert.equal(
    tronHexToBase58("0x66426c7ac3d98b29191063833345b6bc540d7278"),
    "TKHuVq1oKVruCGLvqVexFs6dawKv6fQgFs",
    "Tether Treasury TRON"
  );
  assert.equal(
    tronHexToBase58("0x8a4a39b0e62a091608e9631ffd19427d2d338dbd"),
    "TNaRAoLUyYEV2uF7GUrzSjRQTU8v5ZJ5VR",
    "Binance Cold Storage TRON"
  );
  assert.equal(
    tronHexToBase58("TKHuVq1oKVruCGLvqVexFs6dawKv6fQgFs"),
    "TKHuVq1oKVruCGLvqVexFs6dawKv6fQgFs",
    "already-Base58 address passed through unchanged"
  );
});

test("extractCandidatesTRON: parses Transfer events, skips _unconfirmed, converts 20-byte hex to T-addr", () => {
  const events = [
    {
      transaction_id: "abc123",
      block_number: 87139401,
      block_timestamp: 1792086000000,
      result: {
        from: "0x66426c7ac3d98b29191063833345b6bc540d7278",
        to: "0x8a4a39b0e62a091608e9631ffd19427d2d338dbd",
        value: "2500000000", // 2500 USDT
      },
    },
    {
      transaction_id: "unconf1",
      _unconfirmed: true,
      result: {
        from: "0x66426c7ac3d98b29191063833345b6bc540d7278",
        to: "0x8a4a39b0e62a091608e9631ffd19427d2d338dbd",
        value: "9000000000",
      },
    },
    {
      transaction_id: "def456",
      block_number: 87139402,
      block_timestamp: 1792086003000,
      result: { from: "0xAAA", to: "0xAAA", value: "100000000" }, // self, 100 USDT
    },
    {
      transaction_id: "bad1",
      result: { from: "0x1", to: "0x2" }, // no value → skipped
    },
  ];
  const out = extractCandidatesTRON(events);
  assert.equal(out.length, 2);
  assert.equal(out[0].chain, "tron");
  assert.equal(out[0].symbol, "USDT");
  assert.equal(out[0].amount, 2500);
  assert.equal(out[0].usd_value, 2500);
  assert.equal(out[0].is_self_transfer, false);
  assert.equal(out[0].from_address, "TKHuVq1oKVruCGLvqVexFs6dawKv6fQgFs");
  assert.equal(out[0].to_address, "TNaRAoLUyYEV2uF7GUrzSjRQTU8v5ZJ5VR");
  assert.equal(out[1].is_self_transfer, true);
});

test("extractCandidatesTRON: empty/null safe", () => {
  assert.deepEqual(extractCandidatesTRON([]), []);
  assert.deepEqual(extractCandidatesTRON(null), []);
  assert.deepEqual(extractCandidatesTRON([{ result: {} }]), []);
});

// Live test: hits the real TronGrid API. Skipped gracefully if offline.
test("fetchTronEvents: live TronGrid returns Transfer events", async (t) => {
  let events;
  try {
    events = await fetchTronEvents(Date.now() - 600000, 5);
  } catch (e) {
    t.skip(`TronGrid unreachable: ${e.message}`);
    return;
  }
  assert.ok(Array.isArray(events), "array returned");
  assert.ok(events.length > 0, "at least one recent event");
  const e = events[0];
  assert.ok(e.transaction_id, "has transaction_id");
  assert.ok(e.result && e.result.from && e.result.to, "has from/to");
  assert.ok(e.block_timestamp > Date.now() - 3600000, "recent timestamp");
  // end-to-end parse of live data into canonical Base58 T-addresses
  const parsed = extractCandidatesTRON(events);
  assert.ok(parsed.length > 0, "live events parse to candidates");
  assert.ok(parsed.every((c) => c.chain === "tron" && c.symbol === "USDT"));
  assert.ok(parsed.every((c) => /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(c.from_address)), "live from_address converted to Base58 T-addr");
  assert.ok(parsed.every((c) => /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(c.to_address)), "live to_address converted to Base58 T-addr");
});
