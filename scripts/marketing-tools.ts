import { glossary } from "./marketing-glossary";

export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .trim();
const label = (el: HTMLElement) =>
  el.querySelector("span")?.textContent?.trim() || el.textContent?.trim() || "";

function enhanceNavigation() {
  const items = Array.from(
    document.querySelectorAll<HTMLElement>(".app > .sb .ni"),
  );
  for (const item of items) {
    item.setAttribute("role", "button");
    item.tabIndex = 0;
    item.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
        event.preventDefault();
        item.click();
      }
    });
  }
  const active = () => {
    for (const item of items) {
      if (item.classList.contains("active"))
        item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
  };
  active();
  new MutationObserver(active).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-page"],
  });

  const calendar = document.getElementById("calZ");
  if (calendar) {
    const rename = () => {
      for (const button of calendar.querySelectorAll<HTMLButtonElement>(
        "button.cn",
      )) {
        const arrow = button.querySelector("use")?.getAttribute("href");
        if (arrow === "#i-cl" || arrow === "#i-cr") {
          button.setAttribute(
            "aria-label",
            arrow === "#i-cl" ? "Tháng trước" : "Tháng sau",
          );
        }
      }
    };
    rename();
    new MutationObserver(rename).observe(calendar, {
      childList: true,
      subtree: true,
    });
  }
  return items;
}

export function mountMarketingTools(
  bar: Element,
  help: HTMLButtonElement | null,
  more: HTMLButtonElement,
) {
  const menu = enhanceNavigation();
  const search = document.createElement("button");
  search.className = "vn-find";
  search.type = "button";
  search.title = "Tìm trong Marketing";
  search.setAttribute("aria-label", search.title);
  search.setAttribute("aria-keyshortcuts", "Control+k Meta+k");
  search.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><span>Tìm trong Marketing</span><kbd>Ctrl K</kbd>';

  const dialog = document.createElement("dialog");
  dialog.className = "vk-lookup";
  dialog.setAttribute("aria-labelledby", "vk-lookup-title");
  dialog.innerHTML =
    '<header><h2 id="vk-lookup-title"></h2><button type="button" aria-label="Đóng tra cứu">×</button></header><input type="search" autocomplete="off"><p role="status"></p><div class="vk-results"></div>';
  bar.append(dialog);
  const title = dialog.querySelector("h2")!;
  const field = dialog.querySelector("input")!;
  const count = dialog.querySelector("p")!;
  const results = dialog.querySelector<HTMLElement>(".vk-results")!;
  let dictionary = false;
  let from: HTMLElement | undefined;

  // On phones the entire sidebar is hidden by the layout. A restriction on
  // an individual entry must still be honoured, both at search and at click.
  const allowed = (entry: HTMLElement) =>
    entry.isConnected &&
    !entry.closest(
      '[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"],[disabled]',
    ) &&
    getComputedStyle(entry).display !== "none" &&
    getComputedStyle(entry).visibility !== "hidden";
  function render() {
    const q = fold(field.value);
    const fragment = document.createDocumentFragment();
    if (dictionary) {
      for (const [term, description] of glossary) {
        if (!fold(term + " " + description).includes(q)) continue;
        const item = document.createElement("article");
        const heading = document.createElement("strong");
        heading.textContent = term;
        item.append(heading, document.createTextNode(description));
        fragment.append(item);
      }
    } else {
      const option = (text: string, action: () => void) => {
        const choice = document.createElement("button");
        choice.type = "button";
        choice.textContent = text;
        choice.addEventListener("click", action);
        fragment.append(choice);
      };
      for (const entry of menu) {
        if (!allowed(entry) || !fold(label(entry)).includes(q)) continue;
        option(label(entry), () => {
          if (!allowed(entry)) {
            render();
            return;
          }
          from = entry.offsetWidth ? entry : more;
          dialog.close();
          entry.click();
        });
      }
      if (fold("Từ điển thuật ngữ").includes(q))
        option("Từ điển thuật ngữ", () => show(true));
    }
    const n = fragment.childElementCount;
    count.textContent = n
      ? n + (dictionary ? " thuật ngữ" : " chức năng")
      : "Không tìm thấy kết quả. Thử từ khóa khác.";
    results.replaceChildren(fragment);
    results.scrollTop = 0;
  }
  function show(terms: boolean) {
    dictionary = terms;
    title.textContent = terms ? "Từ điển thuật ngữ" : "Tìm trong Marketing";
    field.value = "";
    field.placeholder = terms
      ? "Tìm CTR, Lead, chi phí…"
      : "Tìm chức năng, thiết lập, từ điển…";
    field.setAttribute("aria-label", title.textContent);
    render();
    if (!dialog.open) {
      const opener = terms ? help : search;
      from = opener?.closest("[popover]") ? more : (opener ?? more);
      dialog.showModal();
    }
    field.focus();
  }
  field.addEventListener("input", render);
  field.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    const first = results.querySelector("button");
    if (e.key === "Enter" && first) {
      e.preventDefault();
      first.click();
    }
    if (e.key === "ArrowDown" && first) {
      e.preventDefault();
      first.focus();
    }
  });
  dialog
    .querySelector("button")!
    .addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    results.replaceChildren();
    field.value = "";
    from?.focus();
  });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      dialog.close();
    }
  });
  search.addEventListener("click", () => show(false));
  if (help) {
    help.removeAttribute("onclick");
    help.setAttribute("aria-label", "Từ điển thuật ngữ");
    help.addEventListener("click", () => show(true));
  }
  document.addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      (!e.ctrlKey && !e.metaKey) ||
      e.key.toLowerCase() !== "k" ||
      e.altKey
    )
      return;
    if (
      !bar.getClientRects().length ||
      bar.closest('[inert],[hidden],[aria-hidden="true"]')
    )
      return;
    if (dialog.open) {
      e.preventDefault();
      return;
    }
    if (
      document.querySelector("dialog[open]") ||
      [...document.querySelectorAll<HTMLElement>('.mb,[role="dialog"]')].some(
        (el) =>
          el.offsetWidth &&
          el.offsetHeight &&
          getComputedStyle(el).visibility !== "hidden",
      )
    )
      return;
    e.preventDefault();
    show(false);
  });
  return search;
}
