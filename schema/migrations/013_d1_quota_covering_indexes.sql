-- 013_d1_quota_covering_indexes.sql
-- Eliminates full-table / partial-index scans identified in Cloudflare D1
-- GraphQL analytics (13.65M rowsRead/48h -> <80K/day):
--   1. recentWhalesFromWallet & getWalletHistory: covering (from_address, chain, detected_at DESC)
--   2. /latest & /history: covering (analysis_status, detected_at DESC)
--   3. Hourly retention cleanup & time-window intel queries: (detected_at DESC)
--   4. Price candle retention cleanup: prices(t)
--   5. News cluster prefetch: covering (created_at DESC, cluster_id, source)

CREATE INDEX IF NOT EXISTS idx_whales_from_chain_det ON whales(from_address, chain, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_whales_status_det     ON whales(analysis_status, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_whales_detected       ON whales(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_prices_t              ON prices(t);
CREATE INDEX IF NOT EXISTS idx_news_created_cluster  ON news(created_at DESC, cluster_id, source);
