import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("monitor.html updates SVG nodeScanner via setAttribute('class', ...)", () => {
  const html = read("docs/monitor.html");
  assert.match(html, /nodeScanner"\)\.setAttribute\("class"/);
  assert.doesNotMatch(html, /nodeScanner"\)\.className\s*=/);
});

test("monitor.html formats ms timestamps (>1e12) as Cursor Sync UTC instead of block height", () => {
  const html = read("docs/monitor.html");
  assert.match(html, /rawBlk\s*>\s*1e12/);
  assert.match(html, /Cursor Sync/);
  assert.match(html, /IDLE · 0 IDX/);
  assert.doesNotMatch(html, /7\.27M → 252K\/day/);
});

test("wallet.html validates wallet addresses and rejects XSS/invalid strings", () => {
  const html = read("docs/wallet.html");
  const m = html.match(/function isValidWalletAddr\(addr\)\{[\s\S]*?\r?\n\}/);
  assert.ok(m, "isValidWalletAddr function missing");
  // eslint-disable-next-line no-new-func
  const isValid = new Function(`${m[0]}; return isValidWalletAddr;`)();
  assert.equal(isValid("<img src=x onerror=alert(1)>"), false);
  assert.equal(isValid("notanaddress"), false);
  assert.equal(isValid(""), false);
  assert.equal(isValid("0xbbbbbbbbbb9cc5e90e3b3af64bdaf62c37eeffcb"), true);
  assert.equal(isValid("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"), true);
  assert.equal(isValid("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"), true);
  assert.equal(isValid("11111111111111111111111111111111"), true);
  assert.match(html, /Invalid Wallet Address/);
  assert.match(html, /Not Indexed Yet/);
});

test("stats.html handles /leaderboard { ok: false, error: 'not built yet' }", () => {
  const html = read("docs/stats.html");
  assert.match(html, /b\.ok === false/);
  assert.match(html, /not built yet/);
  assert.match(html, /Leaderboard Warming Up/);
});

test("content brief avoids contradictory neutral hook/signal phrasing", () => {
  const src = read("src/content.js");
  assert.doesNotMatch(src, /No strong signal here — but worth watching\./);
  assert.match(src, /signal === "neutral"/);
  const html = read("docs/content.html");
  assert.match(html, /isNeutralContradiction/);
});
