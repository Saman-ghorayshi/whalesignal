# WhaleSignal (SONAR)

Tracks large wallet transfers across **Bitcoin, Ethereum, Solana, TRON, BSC, and Base** with live market snapshots and alert delivery on Cloudflare Workers.

[Live Portal](https://saman-ghorayshi.github.io/whalesignal/) · [Stats](https://saman-ghorayshi.github.io/whalesignal/stats.html) · [Wallet Forensics](https://saman-ghorayshi.github.io/whalesignal/wallet.html) · [Monitor](https://saman-ghorayshi.github.io/whalesignal/monitor.html)

<p align="center">
  <img src="docs/assets/portal-preview.png" alt="WhaleSignal SONAR live portal" width="880">
</p>

---

## Architecture

8 decoupled Cloudflare Workers share one D1 database, KV caches, and 2 Cloudflare Queues (`whalesignal-q`, `whalesignal-bot-q`):

```mermaid
flowchart LR
    C["6 Chains<br/>BTC · ETH · SOL · TRON · BSC · Base"] --> SC["scanner<br/>1-min cron"]
    SC -->|"interesting_score >= 50"| Q1["Queue: whalesignal-q"]
    SC --> D1[("Cloudflare D1")]
    PR["price · news · sentiment<br/>cron workers"] --> KV["Cloudflare KV"]
    Q1 --> AN["analyst<br/>TA + Motive + LLM"]
    KV --> AN
    D1 --> AN
    AN --> Q2["Queue: whalesignal-bot-q"]
    Q2 --> BOT["bot<br/>Telegram + REST API"]
    BOT --> WEB["GitHub Pages Portal (docs/)"]
    EV["eval<br/>1h / 6h / 24h scorer"] --> D1
    EV --> KV
```

| Worker | Config | Trigger | Role |
|---|---|---|---|
| `whalesignal-scanner` | [wrangler.scanner.toml](wrangler.scanner.toml) | `* * * * *` | Multi-chain block/event ingestion, confirmation depth, Base58Check TRON conversion, Solana ATA deltas, dedup-first D1 quota guard |
| `whalesignal-analyst` | [wrangler.analyst.toml](wrangler.analyst.toml) | Queue + hourly retry | Template fast-path + LLM synthesis (Groq/Gemini fallback), semantic & amount hallucination guards, causal chain & chart generation |
| `whalesignal-bot` | [wrangler.bot.toml](wrangler.bot.toml) | HTTP + Queue | Telegram webhook & channel delivery, atomic `delivered` claim, KV-cached public REST API (`/health`, `/latest`, `/stats`, `/history`, `/leaderboard`, `/intel`, `/wallet/:addr`, `/graph/:addr`, `/patterns/:addr`) |
| `whalesignal-eval` | [wrangler.eval.toml](wrangler.eval.toml) | `7 * * * *` | Scores matured directional predictions at 1h, 6h, and 24h horizons and updates the KV leaderboard |
| `whalesignal-news` | [wrangler.news.toml](wrangler.news.toml) | `*/5 * * * *` | Adaptive ETag-aware RSS ingestion across crypto & macro outlets with cross-outlet dedupe clustering |
| `whalesignal-price` | [wrangler.price.toml](wrangler.price.toml) | `*/10 * * * *` | Hourly OHLCV ingestion and precomputed TA snapshots (`ta_cache:{SYM}`) |
| `whalesignal-sentiment` | [wrangler.sentiment.toml](wrangler.sentiment.toml) | `*/15 * * * *` | Composite sentiment from Fear & Greed, perpetual funding rates, Deribit P/C ratio, ETF flows, and news |
| `whalesignal-health` | [wrangler.health.toml](wrangler.health.toml) | `*/5 * * * *` | Watchdog monitoring worker reachability, D1/KV health, and scanner freshness |

---

## Engineering Highlights

- **D1 Free-Tier Quota Engineering:** Covering indexes ([013_d1_quota_covering_indexes.sql](schema/migrations/013_d1_quota_covering_indexes.sql)), dedup-before-history lookups, per-tick shared wallet maps, and KV-backed public read caching cut D1 row reads by ~90× (to ~195k/day vs 5M cap). In-block `(chain, tx_hash, symbol)` deduplication, KV-backed seen-tx / seen-URL ring buffers, and incremental candle upserts keep D1 rows written well under Cloudflare's 100k/day free-tier ceiling.
- **Deterministic Anti-Hallucination & Semantic Guards:** Every LLM response passes schema parsing, directional contradiction checks, evidence-count confidence caps, and numeric amount reconciliation against exact on-chain values.
- **Multi-Chain Address Hygiene:** Exact BigInt wei/token conversion, TronGrid hex-to-Base58Check (`T...`) conversion, Solana case-sensitive ATA delta tracking, and validated exchange wallet labels ([wallet_labels/exchanges.json](wallet_labels/exchanges.json)).
- **Risk-Guarded Paper-Trading Loop:** [trading_loop/](trading_loop/) runs dialectic bear/bull evaluation behind 8 deterministic risk guards (cumulative realized PnL reserve, exposure headroom clamping, non-positive size rejection, mandatory stop-loss, leverage bounds).
- **Liquid Glass Deep-Sea Sonar Portal (`docs/`):** All 6 views (`index`, `stats`, `history`, `wallet`, `monitor`, `content`) share [docs/sonar-glass.css](docs/sonar-glass.css) + [docs/sonar-theme.js](docs/sonar-theme.js) — pelagic abyss dark / frost-day light themes, Hybrid frosted-glass cards with specular rims, floating glass tab bar, bioluminescent cyan telemetry, and automatic KV-cache fallback banners when D1 hits free-tier daily caps.

---

## Verification

```bash
# Node unit & integration suites
node tests/run_tests.js

# Python trading_loop suites
python -m pytest -q
```

## Deployment

```bash
python deploy_all.py
```

Live API health check:
```bash
curl -s https://whalesignal-bot.mv3sxp7x4fkv-6d9.workers.dev/health
```

## License

MIT — [LICENSE](LICENSE). Built by [Saman Ghorayshi](https://github.com/Saman-ghorayshi).
