/* SONAR — Shared Liquid Glass Theme Toggle & Active Tab Indicator */
(function () {
  const html = document.documentElement;
  const saved = localStorage.getItem("sonar_theme") || "dark";
  html.setAttribute("data-theme", saved);

  function mount() {
    const hdr = document.querySelector(".hdr");
    if (!hdr || document.getElementById("sonarThemeBtn")) return;
    const btn = document.createElement("button");
    btn.id = "sonarThemeBtn";
    btn.type = "button";
    btn.className = "sonar-theme-btn";
    btn.setAttribute("aria-label", "Toggle light or dark theme");
    btn.textContent = html.getAttribute("data-theme") === "dark" ? "LIGHT" : "DARK";
    btn.addEventListener("click", () => {
      const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
      html.setAttribute("data-theme", next);
      localStorage.setItem("sonar_theme", next);
      btn.textContent = next === "dark" ? "LIGHT" : "DARK";
    });
    const right = hdr.querySelector(".hdr-r, .live");
    if (right) right.appendChild(btn);
    else hdr.appendChild(btn);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
