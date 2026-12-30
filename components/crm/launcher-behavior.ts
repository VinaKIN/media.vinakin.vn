import {currentLayout,activeAdmin,openStudio,watchLayout,tablesForMenu} from "../../shared/shell/preview";
import {appNames} from "../../shared/shell/layout";
const limit = 4;
const defaults = [
  "people",
  "workflow",
  "hr",
  "payroll",
  "business",
  "marketing",
  "chat",
  "settings",
];

export function readPins(value: string | null, allowed: string[]) {
  const initial = defaults.filter((id) => allowed.includes(id)).slice(0, limit);
  if (value === null) return initial;
  try {
    const list: unknown = JSON.parse(value);
    if (!Array.isArray(list)) return initial;
    const valid = list.filter(
      (id): id is string => typeof id === "string" && allowed.includes(id),
    );
    return list.length && !valid.length
      ? initial
      : [...new Set(valid)].slice(0, limit);
  } catch {
    return initial;
  }
}

// Moving a pin never removes a different app. To add at capacity, unpin first.
export function movePin(pins: string[], id: string, position: number) {
  if (!pins.includes(id) && pins.length >= limit) return pins;
  const next = pins.filter((pin) => pin !== id);
  next.splice(Math.max(0, Math.min(position, next.length)), 0, id);
  return next;
}
export function searchApp(text: string) {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
}

// Only the directory rendered for this session supplies links. Storage holds IDs only.
// Marketing uses the same controller on its static markup as React does on mount.
export function attachLauncher(root: HTMLDivElement | null) {
  if (!root) return;
  const picker = root;
  const query = <T extends HTMLElement = HTMLElement>(s: string) =>
    picker.querySelector<T>(s)!;
  const search = query<HTMLInputElement>(".vk-find input");
  const grid = query(".vk-pins");
  const favorites = query(".vk-favorite");
  const hint = query(".vk-hint");
  const edit = query<HTMLButtonElement>(".vk-edit");
  const message = query(".vk-note");
  const directory = query(".vk-directory");
  const apps = new Map(
    Array.from(picker.querySelectorAll<HTMLElement>(".vk-app"), (e) => [
      e.dataset.app!,
      e,
    ]),
  );
  const groups = Array.from(
    picker.querySelectorAll<HTMLElement>(".vk-app-group"),
  );
  const legacy = picker.querySelector<HTMLAnchorElement>(".vk-legacy-marketing");
  const ids = [...apps.keys()];
  const customizable = picker.dataset.layout==="preview";
  // When both destinations exist, use the suite names even without a saved layout.
  if (!customizable && picker.dataset.scope === "preview" && apps.has("people")) {
    const attendance = apps.get("hr");
    const label = attendance?.querySelector(".vk-app-label strong");
    if (attendance && label) {
      label.textContent = appNames.hr;
      attendance.dataset.name = appNames.hr;
    }
  }
  const manage=query<HTMLButtonElement>(".vk-manage-page");
  const tables=query<HTMLElement>(".vk-custom-tables");
  const excluded=new Set<string>();
  const aliases=new Map<string,string>();
  function syncLayout(){
    excluded.clear();
    for (const [id, app] of apps) {
      if (app.hasAttribute("data-vhidden")) excluded.add(id);
    }
    if(!customizable)return;
    if(manage)manage.hidden=!activeAdmin();
    const state=currentLayout();
    if(tables){
      const prefix=location.pathname.includes("/v5/")?"":"v5/";
      tables.replaceChildren(...tablesForMenu(state).map(row=>{
        const link=document.createElement("a");
        link.href=prefix+"permissions.html#app."+encodeURIComponent(row.code);
        link.textContent=row.title+" · Bảng tùy chỉnh";
        return link;
      }));
    }
    restoreDensity();
    aliases.clear();
    state.apps.forEach((item,i)=>{
      const app=apps.get(item.id);
      if(!app)return;
      const original=appNames[item.id];
      if(item.name!==original)aliases.set(item.id,item.name);
      const text=app.querySelector<HTMLElement>(".vk-app-label :is(strong,b)");
      if(text&&text.textContent!==item.name)text.textContent=item.name;
      app.dataset.name=item.name;
      const slot=app.closest<HTMLElement>(".vk-workflow-row")??app;
      slot.style.order=String(i+1);
      if(item.hidden)excluded.add(item.id);
    });
  }
  const key = "vk.launcher.pins.v1." + picker.dataset.scope;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const density = query<HTMLButtonElement>(".vk-density");
  const densityKey = "vk.ui.compact.v1";
  const showDensity = (compact: boolean) => {
    document.documentElement.toggleAttribute("data-vk-compact", compact);
    density.setAttribute("aria-pressed", String(compact));
  };
  let localOnly = false;
  function restoreDensity() {
    const mode=customizable?currentLayout().density:"personal";
    density.disabled=mode!=="personal";
    density.title=density.disabled?"Quản trị đã chọn bố cục chung":"Bố cục gọn cho các ứng dụng";
    if(density.disabled){showDensity(mode==="compact");return}
    if (localOnly) return;
    try {
      showDensity(localStorage.getItem(densityKey) === "1");
    } catch {
      localOnly = true;
    }
  }
  restoreDensity();
  window.addEventListener("pageshow", restoreDensity, options);
  window.addEventListener("storage", (e) => {
    if (e.key === densityKey || e.key === null) restoreDensity();
  }, options);
  density.addEventListener("click", () => {
    const compact = density.getAttribute("aria-pressed") !== "true";
    showDensity(compact);
    try {
      localStorage.setItem(densityKey, compact ? "1" : "0");
    } catch {
      localOnly = true;
    }
    message.textContent = (compact ? "Đã bật bố cục gọn" : "Đã trở về bố cục chuẩn") + (localOnly ? " trong trang này." : ".");
  }, options);
  let pins = readPins(null, ids),
    editing = false,
    volatile = false;
  let dragged: string | undefined;
  let touch: { id: number; x: number; y: number; app: string } | undefined;
  let suppress = false;
  const appName = (id: string) =>
    aliases.get(id)??(id === "hr" ? "Chấm công" : apps.get(id)!.dataset.name!);
  const closest = (event: Event, selector: string) =>
    event.target instanceof Element
      ? event.target.closest<HTMLElement>(selector)
      : null;
  function restore() {
    const allowed = ids.filter(id => !excluded.has(id));
    if (volatile) {
      pins = pins.filter(id => allowed.includes(id));
      return;
    }
    try {
      pins = readPins(localStorage.getItem(key), allowed);
    } catch {
      volatile = true;
      pins = pins.filter(id => allowed.includes(id));
    }
  }
  function command(action: string, text: string, label: string) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.step = action;
    b.textContent = text;
    b.setAttribute("aria-label", label);
    b.title = label;
    return b;
  }
  function draw() {
    picker.dataset.edit = String(editing);
    edit.setAttribute("aria-pressed", String(editing));
    edit.querySelector("span")!.textContent = editing ? "Xong" : "Chỉnh ghim";
    hint.textContent = editing
      ? "Chọn ứng dụng để ghim hoặc bỏ ghim. Kéo thẻ hoặc dùng mũi tên để đổi vị trí. Tối đa 4 ứng dụng."
      : !pins.length
        ? "Chọn Chỉnh ghim hoặc kéo ứng dụng lên đây."
        : "";
    grid.replaceChildren();
    pins.forEach((id, i) => {
      const app = apps.get(id)!;
      const label = appName(id);
      const slot = document.createElement("span");
      slot.dataset.slot = id;
      const tile = app.cloneNode(true) as HTMLElement;
      // Không mang trạng thái ẩn của lần tìm trước sang ghim đã lọc theo quyền.
      tile.hidden = false;
      tile.className = "vk-favorite-app";
      tile.querySelector("small")?.remove();
      tile.querySelector(".vk-app-label :is(strong,b)")!.textContent = label;
      tile.setAttribute("aria-label", editing ? "Bỏ ghim " + label : label);
      if (editing) {
        tile.removeAttribute("popovertarget");
        tile.removeAttribute("popovertargetaction");
        tile.querySelector(".vk-here")?.remove();
        const remove = document.createElement("span");
        remove.className = "vk-remove";
        remove.setAttribute("aria-hidden", "true");
        remove.textContent = "×";
        tile.append(remove);
      }
      slot.append(tile);
      if (editing && pins.length > 1) {
        const controls = document.createElement("span");
        controls.className = "vk-move";
        const back = command("back", "←", "Chuyển " + label + " sang trái");
        const forward = command(
          "forward",
          "→",
          "Chuyển " + label + " sang phải",
        );
        back.disabled = i === 0;
        forward.disabled = i === pins.length - 1;
        controls.append(back, forward);
        slot.append(controls);
      }
      grid.append(slot);
    });
    for (const [id, app] of apps) {
      const active = pins.includes(id);
      app.dataset.pinned = String(active);
      if (editing)
        app.setAttribute(
          "aria-label",
          (active ? "Bỏ ghim " : "Ghim ") + appName(id),
        );
      else app.removeAttribute("aria-label");
    }
    grid.dataset.empty = String(!pins.length);
  }
  function commit(next: string[], notice: string, focus?: string) {
    if (next === pins) {
      message.textContent =
        "Đã đủ 4 ứng dụng. Bỏ ghim một ứng dụng trước khi thêm.";
      return;
    }
    pins = next;
    try {
      localStorage.setItem(key, JSON.stringify(pins));
      volatile = false;
    } catch {
      volatile = true;
    }
    draw();
    message.textContent =
      notice +
      (volatile
        ? " Chỉ giữ đến khi đóng trang vì trình duyệt đang chặn lưu."
        : "");
    if (focus)
      grid
        .querySelector<HTMLElement>(
          '[data-slot="' + focus + '"] .vk-favorite-app',
        )
        ?.focus({ preventScroll: true });
  }
  function filter() {
    const term = searchApp(search.value);
    let found = 0;
    for (const app of apps.values()) {
      app.hidden = excluded.has(app.dataset.app!) || (!!term && !searchApp(app.textContent ?? "").includes(term));
      const row=app.closest<HTMLElement>(".vk-workflow-row");
      if(row)row.hidden=app.hidden;
      if (!app.hidden) found++;
    }
    if (legacy) {
      legacy.hidden = excluded.has("marketing") || (!!term && !searchApp(legacy.textContent ?? "").includes(term));
      if (term && !legacy.hidden) found++;
    }
    for (const group of groups)
      group.hidden = !group.querySelector(".vk-app:not([hidden])");
    favorites.hidden = !!term && !editing;
    directory.hidden = !found;
    directory.dataset.single = String(
      groups.filter((g) => !g.hidden).length === 1,
    );
    if(tables){
      for(const link of Array.from(tables.querySelectorAll("a"))){
        link.hidden=editing||!searchApp(link.textContent??"").includes(term);
        if(!link.hidden)found++;
      }
      tables.hidden=!tables.querySelector("a:not([hidden])");
    }
    for (const section of picker.querySelectorAll<HTMLElement>(".vk-desk-links, .vk-suite-links")) {
      for (const link of section.querySelectorAll("a")) {
        link.hidden = editing ||
          (excluded.has("marketing") && link.hash === "#map") ||
          (excluded.has("workflow") && link.search === "?tab=projects") ||
          (!!term && !searchApp(link.textContent ?? "").includes(term));
        if (!link.hidden) found++;
      }
      section.hidden = !section.querySelector("a:not([hidden])");
    }
    message.textContent = found
      ? ""
      : "Không tìm thấy ứng dụng. Thử tên khác hoặc bỏ từ khóa.";
  }
  function togglePin(id: string, fromGrid: boolean) {
    const present = pins.includes(id);
    commit(
      present ? pins.filter((p) => p !== id) : movePin(pins, id, pins.length),
      (present ? "Đã bỏ ghim " : "Đã ghim ") + appName(id) + ".",
    );
    if (fromGrid) edit.focus({ preventScroll: true });
  }
  function reset() {
    syncLayout();
    restore();
    editing = false;
    search.value = "";
    draw();
    filter();
    picker.scrollTop = 0;
  }
  function clearDrag() {
    dragged = undefined;
    touch = undefined;
    delete picker.dataset.drag;
    grid
      .querySelectorAll("[data-target]")
      .forEach((el) => el.removeAttribute("data-target"));
  }
  function hover(target: Element | null) {
    grid
      .querySelectorAll("[data-target]")
      .forEach((el) => el.removeAttribute("data-target"));
    target
      ?.closest<HTMLElement>("[data-slot]")
      ?.setAttribute("data-target", "true");
  }
  function drop(target: Element | null) {
    const id = dragged;
    const onto = target?.closest<HTMLElement>("[data-slot]")?.dataset.slot;
    clearDrag();
    if (
      !id ||
      !apps.has(id) ||
      id === onto ||
      !target ||
      !favorites.contains(target)
    )
      return;
    const pos = onto ? pins.indexOf(onto) : pins.length;
    commit(
      movePin(pins, id, pos),
      appName(id) +
        " · Vị trí " +
        (Math.min(pos, pins.includes(id) ? pins.length - 1 : pins.length) + 1) +
        ".",
    );
  }
  picker.addEventListener(
    "beforetoggle",
    (event) => {
      clearDrag();
      suppress = false;
      if ((event as ToggleEvent).newState === "open") reset();
    },
    options,
  );
  window.addEventListener(
    "storage",
    (event) => {
      if (event.key !== null && event.key !== key) return;
      clearDrag();
      restore();
      draw();
    },
    options,
  );
  search.addEventListener("input", filter, options);
  edit.addEventListener(
    "click",
    () => {
      editing = !editing;
      search.value = "";
      draw();
      filter();
    },
    options,
  );
  picker.addEventListener(
    "click",
    (event) => {
      if (suppress) {
        event.preventDefault();
        suppress = false;
        return;
      }
      if (!editing) return;
      const step = closest(event, "[data-step]")?.dataset.step;
      const id =
        closest(event, "[data-app]")?.dataset.app ??
        closest(event, "[data-slot]")?.dataset.slot;
      if (!id || !apps.has(id)) return;
      event.preventDefault();
      if (step) {
        const pos = pins.indexOf(id) + (step === "back" ? -1 : 1);
        commit(
          movePin(pins, id, pos),
          appName(id) + " · Vị trí " + (pos + 1) + ".",
          id,
        );
      } else togglePin(id, !!closest(event, "[data-slot]"));
    },
    options,
  );
  picker.addEventListener(
    "keydown",
    (event) => {
      suppress = false;
      event.stopPropagation();
      if (event.key === "Escape" && (search.value || editing)) {
        event.preventDefault();
        if (search.value) {
          search.value = "";
          filter();
        } else {
          editing = false;
          draw();
          filter();
          edit.focus();
        }
      }
      if (event.key === "Enter" && event.target === search) {
        event.preventDefault();
        const first=groups.find(g=>!g.hidden);
        const match=Array.from(first?.querySelectorAll<HTMLElement>(".vk-app:not([hidden],[data-vhidden])")??[])
          .sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top)[0];
        const fallback = legacy && !legacy.hidden ? legacy : null;
        const shortcut = picker.querySelector<HTMLElement>(
          ":is(.vk-desk-links,.vk-suite-links) a:not([hidden],[data-vhidden])",
        );
        (match ?? fallback ?? tables?.querySelector<HTMLElement>("a:not([hidden])") ?? shortcut)?.click();
      }
      const id = closest(event, ".vk-favorite-app")?.dataset.app;
      if (editing && id && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        const pos = pins.indexOf(id) + (event.key === "ArrowLeft" ? -1 : 1);
        if (pos >= 0 && pos < pins.length)
          commit(
            movePin(pins, id, pos),
            appName(id) + " · Vị trí " + (pos + 1) + ".",
            id,
          );
      }
    },
    options,
  );
  picker.addEventListener(
    "dragstart",
    (event) => {
      const id = closest(event, "[data-app]")?.dataset.app;
      if (
        !id ||
        !event.dataTransfer ||
        touch ||
        !apps.has(id) ||
        favorites.hidden
      ) {
        event.preventDefault();
        return;
      }
      dragged = id;
      picker.dataset.drag = "true";
      event.dataTransfer.setData("application/x-vinakin-app", id);
      event.dataTransfer.effectAllowed = "move";
    },
    options,
  );
  favorites.addEventListener(
    "dragover",
    (event) => {
      if (!dragged) return;
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      event.preventDefault();
      hover(event.target as Element);
    },
    options,
  );
  favorites.addEventListener(
    "drop",
    (event) => {
      event.preventDefault();
      if (
        !dragged ||
        event.dataTransfer?.getData("application/x-vinakin-app") !== dragged
      ) {
        clearDrag();
        return;
      }
      drop(event.target as Element);
    },
    options,
  );
  picker.addEventListener("dragend", clearDrag, options);
  // On touch, restrict dragging to pin editing so ordinary swipes still scroll the menu.
  picker.addEventListener(
    "pointerdown",
    (event) => {
      suppress = false;
      if (!editing || event.pointerType === "mouse" || !event.isPrimary) return;
      const item = closest(event, ".vk-favorite-app");
      if (!item?.dataset.app) return;
      item.setPointerCapture(event.pointerId);
      touch = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        app: item.dataset.app,
      };
    },
    options,
  );
  picker.addEventListener(
    "pointermove",
    (event) => {
      if (!touch || event.pointerId !== touch.id) return;
      if (
        !dragged &&
        Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 8
      )
        return;
      dragged = touch.app;
      picker.dataset.drag = "true";
      hover(document.elementFromPoint(event.clientX, event.clientY));
    },
    options,
  );
  picker.addEventListener(
    "pointerup",
    (event) => {
      if (!touch || event.pointerId !== touch.id) return;
      touch = undefined;
      if (dragged) {
        suppress = true;
        drop(document.elementFromPoint(event.clientX, event.clientY));
      }
    },
    options,
  );
  // Desktop browsers send pointercancel as soon as a native drag begins.
  picker.addEventListener(
    "pointercancel",
    (event) => {
      if (touch?.id === event.pointerId) clearDrag();
    },
    options,
  );
  manage?.addEventListener("click",openStudio,options);
  const stop=customizable?watchLayout(()=>{syncLayout();restore();draw();filter()}):null;
  reset();
  return () => {controller.abort();stop?.()};
}
