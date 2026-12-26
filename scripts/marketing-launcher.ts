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
syncMode();
document.addEventListener("DOMContentLoaded", () => {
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
  const gear = document.createElement("button");
  gear.type = "button";
  gear.title = "Thiết lập hệ thống";
  gear.setAttribute("aria-label", gear.title);
  const destination = new URL("settings.html", document.baseURI);
  gear.onclick = () => location.assign(destination);
  tools.append(panel);
  const small = matchMedia("(max-width: 760px)");
  function organize() {
    if (small.matches) {
      gear.textContent = gear.title;
      panel.append(gear);
      panel.append(mode!);
      if (help) panel.append(help);
    } else {
      panel.hidePopover();
      bell!.before(mode!);
      if (help) more.before(help);
      gear.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M10 2h4l.7 2.6 2.2 1.2 2.6-.6 2 3.5-1.9 2v2.6l1.9 2-2 3.5-2.6-.6-2.2 1.2L14 22h-4l-.7-2.6-2.2-1.2-2.6.6-2-3.5 1.9-2v-2.6l-1.9-2 2-3.5 2.6.6 2.2-1.2Z"/><circle cx="12" cy="12" r="3.4"/></svg>';
      more.before(gear);
    }
  }
  panel.addEventListener("click", () => panel.hidePopover());
  small.addEventListener("change", organize);
  organize();
});
