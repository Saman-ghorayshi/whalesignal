// Shared runtime API config for all SONAR portal pages.
// Always hits the live canonical Cloudflare Worker unless overridden via ?api=...
(function () {
  const params = new URLSearchParams(window.location.search);
  const DEFAULT_API = "https://whalesignal-bot.mv3sxp7x4fkv-6d9.workers.dev";
  window.SONAR_API = (params.get("api") || window.SONAR_API || DEFAULT_API).replace(/\/+$/, "");
  window.SONAR_EVAL_API = (params.get("eval_api") || window.SONAR_API).replace(/\/+$/, "");
  window.SONAR_REPO = "https://github.com/Saman-ghorayshi/whalesignal";
})();
