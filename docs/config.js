// Shared runtime API config for all SONAR portal pages.
// Override locally or via ?api=https://your-worker.workers.dev
(function () {
  const params = new URLSearchParams(window.location.search);
  const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  const DEFAULT_API = "https://whalesignal-bot.mv3sxp7x4fkv-6d9.workers.dev";
  window.SONAR_API = (params.get("api") || window.SONAR_API || (isLocal ? "http://127.0.0.1:8787" : DEFAULT_API)).replace(/\/+$/, "");
  window.SONAR_EVAL_API = (params.get("eval_api") || window.SONAR_API).replace(/\/+$/, "");
  window.SONAR_REPO = "https://github.com/Saman-ghorayshi/whalesignal";
})();
