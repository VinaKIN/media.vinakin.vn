import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { PageStudio } from "../shared/shell/PageStudio";
import { mountMarketingJourney } from "./marketing-journey";
import { mountMarketingTools } from "./marketing-tools";
import { mountMarketingLogin } from "./marketing-login";
import { bindEntry } from "./suite-entry";
import { attachLauncher } from "../components/crm/launcher-behavior";
import { themeKey, themeName } from "../components/crm/theme";
attachLauncher(document.querySelector<HTMLDivElement>("#vk-picker"));

// Marketing uses plain HTML. Keep its own event handlers, permissions and login gate.
function syncMode() {
  try {
    const mode = themeName(localStorage.getItem(themeKey));
    if (document.documentElement.dataset.theme !== mode) {
      document.documentElement.dataset.theme = mode;
      (window as Window & { initTheme?: () => void }).initTheme?.();
    }
  } catch {
    document.documentElement.dataset.theme ??= "light";
  }
}
// The static session check can open the old dialog before DOMContentLoaded.
// Keep its fields out of view until the shared frame has taken ownership.
document.documentElement.classList.add("vi-starting");
document.addEventListener("DOMContentLoaded", () => {
  createRoot(document.body.appendChild(document.createElement("div"))).render(createElement(PageStudio));
  try {
    const home = bindEntry();
    if (home) document.title = "VinaKIN · Bàn Làm Việc";
    mountMarketingLogin(home);
  } finally {
    document.documentElement.classList.remove("vi-starting");
  }
}, { once: true });

syncMode();
document.addEventListener("DOMContentLoaded", () => {
  mountMarketingJourney();
  window.addEventListener("pageshow", syncMode);
  window.addEventListener("storage", (e) => {
    if (e.key === themeKey || e.key === null) syncMode();
  });
  const bar = document.querySelector<HTMLElement>(".app > .mn > .top");
  const title = bar?.querySelector("#ttl");
  const trigger = bar?.querySelector(".vk-switch");
  const tools = bar?.querySelector(".tools");
  const user = document.getElementById("avBtn");
  const mode = document.getElementById("themeBtn");
  const bell = document.getElementById("bellN")?.closest("button");
  const help = tools?.querySelector<HTMLButtonElement>('[title="Từ điển thuật ngữ"]');
  const app = bar?.closest(".app");
  if (!app || !bar || !trigger || !title || !tools || !user || !mode || !bell) return;
  app.classList.add("vn-marketing");
  installCalendarMascot();
  bar.classList.add("vn-head");
  const brand = document.createElement("div");
  brand.className = "vn-brand";
  brand.innerHTML = '<span class="vn-mark"><i class="vn-logo" aria-hidden="true"></i><b>VinaKIN</b></span>';
  brand.prepend(trigger);
  const caption = document.createElement("div");
  caption.className = "vn-title";
  caption.append(title);
  bar.prepend(brand, caption);
  app.prepend(bar);
  tools.classList.add("vn-tools");
  user.classList.add("vn-account");
  user.setAttribute("role", "button");
  user.setAttribute("aria-label", "Tài khoản");
  user.tabIndex = 0;
  user.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      user.click();
    }
  });
  bell.classList.add("vn-bell");
  bell.setAttribute("aria-label", "Thông báo");
  const more = document.createElement("button"),
    panel = document.createElement("div");
  more.className = "vn-more";
  more.title = "Chức năng khác";
  more.setAttribute("aria-label", more.title);
  more.textContent = "⋯";
  panel.className = "vn-panel";
  panel.popover = "auto";
  panel.innerHTML = "<strong>Chức năng khác</strong>";
  more.popoverTargetElement = panel;
  user.before(more);
  const gear = document.createElement("a");
  gear.href = "settings.html";
  gear.title = "Thiết lập hệ thống";
  gear.setAttribute("aria-label", gear.title);
  tools.append(panel);
  const find = mountMarketingTools(bar, help ?? null, more);
  const small = matchMedia("(max-width: 760px)");
  function organize() {
    gear.classList.toggle("round", !small.matches);
    gear.style.display = small.matches ? "" : "inline-flex";
    if (small.matches) {
      gear.textContent = gear.title;
      panel.append(find, mode!, gear);
      if (help) panel.append(help);
    } else {
      panel.hidePopover();
      bell!.before(find, mode!);
      if (help) more.before(help);
      gear.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M10 2h4l.7 2.6 2.2 1.2 2.6-.6 2 3.5-1.9 2v2.6l1.9 2-2 3.5-2.6-.6-2.2 1.2L14 22h-4l-.7-2.6-2.2-1.2-2.6.6-2-3.5 1.9-2v-2.6l-1.9-2 2-3.5 2.6.6 2.2-1.2Z"/><circle cx="12" cy="12" r="3.4"/></svg>';
      more.before(gear);
    }
  }
  panel.addEventListener("click", () => panel.hidePopover());
  small.addEventListener("change", organize);
  organize();
});

// The dashboard replaces the contents of greetZ on each refresh.
// Enhance that one image without changing navigation or the sign-in flow.
function installCalendarMascot() {
  const host = document.getElementById("greetZ");
  if (!host) return;
  const key = "vk.ui.mascot.hidden.v1";
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-width: 361px)");
  let hidden = false;
  const button = document.createElement("button");
  button.className = "vk-character-toggle";
  button.type = "button";
  function render() {
    const image = host?.querySelector<HTMLImageElement>("img.gm");
    if (!host || !image) return;
    const label = hidden ? "Hiện linh vật VinaKIN" : "Ẩn linh vật VinaKIN";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12Q12 -5 22 12Q12 29 2 12Z"/><circle cx="12" cy="12" r="3"/>' + (hidden ? "" : '<path d="M3 3L21 21"/>') + '</svg>';
    host.dataset.vkCover = hidden ? "off" : "on";
    const file = "assets/mascot2/actions/calendar." + (!hidden && motion.matches ? "gif" : "webp");
    if (image.getAttribute("src") !== file) image.src = file;
    image.dataset.action = "calendar";
    if (!host.contains(button)) host.append(button);
  }
  function sync() {
    try { hidden = localStorage.getItem(key) === "1"; } catch { /* keep the session setting */ }
    render();
  }
  button.addEventListener("click", () => {
    hidden = !hidden;
    try { localStorage.setItem(key, hidden ? "1" : "0"); } catch { /* private browsing */ }
    render();
  });
  new MutationObserver(render).observe(host, { childList: true });
  motion.addEventListener("change", render);
  window.addEventListener("storage", sync);
  window.addEventListener("pageshow", sync);
  sync();
}
