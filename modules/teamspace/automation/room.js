import {
  schema,
  sample,
  apply,
  live,
  stages,
  templates,
} from "../flow/logic/model";
import { schema as bookSchema, seed, dayAt } from "../logic/model";
import { writeXlsx, readSheets } from "../../../shared/data/logic/sheet";
import {
  operators,
  fields,
  eventData,
  assignPoint,
  execute,
  validate,
  expand,
  sampleEvent,
  hasLoop,
  ensureRevision,
  eventKey,
  requireActor,
  reviewBatch,
  needsReview,
  safeRoles,
} from "./logic/engine";
const STORE = "vk.workflow.studio.preview.2",
  LAB = "vk.workflow.local.1";
import { roomStyle } from "./skin";
import { studioTheme } from "./studio-theme";
import { flowSummary, inApplication, matchesState, windowSummary } from "./logic/overview";
export function mountRoom(island, homeUrl, actor, onNotice, onGoals, showBoard) {
  const root=island.shadowRoot||island.attachShadow({mode:"open"});
  const style=document.createElement("style");
  style.textContent=roomStyle+studioTheme;
  const host=document.createElement("div");
  host.className="aw";
  root.replaceChildren(style,island.previousElementSibling.cloneNode(true),host);
  // Keep the searchable input in the main focus tree for the suite shortcut.
  const suiteSearch=document.createElement("input");
  suiteSearch.type="search";
  suiteSearch.id="searchQ";
  suiteSearch.slot="search";
  suiteSearch.placeholder="Tên màn hình, luồng hoặc mã DH-052";
  suiteSearch.setAttribute("aria-label",suiteSearch.placeholder);
  island.append(suiteSearch);
  const manager = actor === "manager";
  const controller = new AbortController(),
    today = dayAt(Date.now());
  const listen = (target, name, action) =>
    target.addEventListener(name, action, { signal: controller.signal });
  const stop = () => {
    controller.abort();
    clearTimeout(timer);
    suiteSearch.remove();
    root.replaceChildren();
  };
  host.innerHTML =
    '<div id="app"></div><dialog id="pop"></dialog><div class="toast" role="status" id="toast"></div>';
  const link = (tab, view = "", other = "") =>
    homeUrl +
    "?tab=" +
    tab +
    (view ? "&view=" + encodeURIComponent(view) : "") +
    (manager ? "" : "&role=director") +
    other;
  const orderUrl = (id = "") => link("automation", id, "&classic=1");

  const $ = (id) => id==="searchQ"?suiteSearch:host.querySelector("#" + id),
    pop = $("pop"),
    clone = (x) => JSON.parse(JSON.stringify(x)),
    esc = (x) =>
      String(x ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;"),
    fold = (x) =>
      String(x)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replaceAll("đ", "d"),
    I = (k, s = 17) =>
      `<svg width="${s}" height="${s}" aria-hidden="true" viewBox="0 0 24 24"><use href="#aw-${k}"></use></svg>`,
    B = (label, cmd, icon = "", cl = "", more = "") =>
      `<button class="${cl}" data-c="${esc(cmd)}" ${more}>${icon ? I(icon) : ""}${label}</button>`,
    sq = (icon, cmd, title, cl = "") =>
      B(
        "",
        cmd,
        icon,
        "sq " + cl,
        `title="${esc(title)}" aria-label="${esc(title)}"`,
      ),
    tag = (x, c = "") => `<span class="tag ${c}">${esc(x)}</span>`,
    ic = (x, c = "blue") => `<span class="icon ${c}">${I(x, 18)}</span>`,
    sel = (id, arr, val, label) =>
      `<select id="${id}" aria-label="${label || id}">${arr
        .map((x) => {
          let [k, v] = Array.isArray(x) ? x : [x, x];
          return `<option value="${esc(k)}" ${String(k) === String(val) ? "selected" : ""}>${esc(v)}</option>`;
        })
        .join("")}</select>`,
    field = (name, html) => `<label class="field">${name}${html}</label>`,
    line = (t, x) => `<div><small>${t}</small><div>${x}</div></div>`,
    empt = (msg = "Không có dữ liệu trong bộ lọc này.") =>
      `<div class="empty">${I("Inbox", 27)}<p>${msg}</p></div>`,
    tab = (arr, n, fn) =>
      `<div class="tabs">${arr.map((v, i) => B(v, fn + ":" + i, "", n === i ? "active" : "", `aria-pressed="${i === n}"`)).join("")}</div>`,
    find = (id, txt, q = "") =>
      `<label class="filter">${I("Search")}<input type="search" aria-label="${txt}" id="${id}" placeholder="${txt}" value="${esc(q)}"></label>`,
    tbl = (heads, rows) =>
      rows
        ? `<div class="table data"><table><thead><tr>${heads.map((t) => "<th>" + t + "</th>").join("")}</tr></thead><tbody>${rows}</tbody></table></div>`
        : empt();
  let timer;
  function toast(txt) {
    clearTimeout(timer);
    $("toast").textContent = txt;
    timer = setTimeout(() => ($("toast").textContent = ""), 3600);
  }
  function dialog(title, body, drawer = false) {
    pop.className = drawer ? "drawer" : "";
    pop.innerHTML = `<div class="split head"><h2 id="modalTitle">${esc(title)}</h2>${sq("X", "close", "Đóng", "quiet")}</div><div class="stack content">${body}<p id="warn" aria-live="polite" class="danger"></p></div>`;
    pop.setAttribute("aria-labelledby", "modalTitle");
    if (!pop.open) pop.showModal();
    pop.scrollTop = 0;
  }
  function confirmIt(title, body, cmd, label = "Xác nhận") {
    dialog(
      title,
      body +
        `<div class="actions">${B("Quay lại", "close")}${B(label, cmd, "Check", "primary")}</div>`,
    );
  }
  const states = [
      "Thành công",
      "Thất bại",
      "Dừng theo điều kiện",
      "Đang chờ",
      "Đã dừng",
    ],
    colors = ["green", "red", "orange", "blue", "purple"],
    status = (n) => tag(states[n], colors[n]);
  const apps = [
      "CRM Kinh doanh",
      "Kho",
      "Chấm công",
      "Workflow",
      "CRM Marketing",
      "Webhook",
    ],
    glyphs = [
      "BriefcaseBusiness",
      "Boxes",
      "Fingerprint",
      "Workflow",
      "Megaphone",
      "Webhook",
    ],
    tints = ["blue", "orange", "green", "purple", "red", "blue"],
    events = [
      [
        "Đơn chuyển sang duyệt công nợ",
        "Khách yêu cầu hủy đơn",
        "Báo giá đã được duyệt",
      ],
      ["Đã giao hàng", "Có phiếu xuất kho"],
      ["Có đơn xin nghỉ", "Đơn nghỉ đã được duyệt"],
      ["Hoàn thành công việc", "Thêm mục tiêu", "Có việc phát sinh"],
      ["Nhận Lead mới", "Có lịch hẹn mới"],
      ["Nhận sự kiện mẫu"],
    ],
    conds = [
      "Luôn chạy",
      "Có người phụ trách",
      "Đã giao đủ",
      "Giao thiếu",
      "Đã thanh toán",
      "Có người duyệt",
      "Khớp mã sự kiện",
    ],
    acts = [
      "Tạo nhiệm vụ",
      "Nhắn Chat",
      "Gửi đề nghị duyệt",
      "Nhắc hạn",
      "Ghi nhật ký",
      "HTTP Request",
    ],
    to = [
      "Kế toán",
      "Kho",
      "Kinh doanh",
      "Quản lý",
      "Người phụ trách",
      "Nhân sự",
      "Điều phối",
      "Điểm nhận mẫu",
    ],
    iconsA = [
      "ListChecks",
      "MessageCircle",
      "FileCheck2",
      "Clock3",
      "History",
      "Send",
    ];
  const foldersDefault = [
    "Đặt hàng",
    "Giao nhận",
    "Nhân sự",
    "Mục tiêu",
    "Tiếp thị",
    "Tích hợp",
  ];
  const examples = [
    ["Kiểm tra công nợ trước khi xuất kho", 0, 0, 1, [0, 1], 0, 0],
    ["Nhắc giao phần còn thiếu", 1, 0, 3, [3, 1], 6, 1],
    ["Báo người duyệt đơn nghỉ", 2, 0, 5, [1], 3, 2],
    ["Hoàn thành việc và báo người giao", 3, 0, 1, [1], 3, 3],
    ["Phân công chăm sóc Lead mới", 4, 0, 1, [0, 3], 2, 4],
    ["Xử lý yêu cầu hủy đơn đã thu tiền", 0, 1, 4, [2, 1], 3, 0],
    ["Đề nghị kiểm tra giao đủ", 1, 0, 2, [2], 3, 1],
    ["Nhận sự kiện và chuyển HTTP", 5, 0, 6, [5], 7, 5],
    ["Giao việc khi thêm mục tiêu", 3, 1, 0, [0], 4, 3],
    ["Nhắc lịch hẹn cho kinh doanh", 4, 1, 0, [1, 3], 2, 4],
    ["Báo kết quả duyệt nghỉ", 2, 1, 0, [1], 4, 2],
    ["Lập việc từ báo giá đã duyệt", 0, 2, 0, [0], 2, 0],
  ];
  function fromTemplate(i) {
    let [name, app, ev, cond, actions, group, folder] = examples[i];
    return {
      name,
      app,
      ev,
      cond,
      folder: foldersDefault[folder],
      steps: actions.map((a) => ({
        a,
        g: group,
        body: "[Mã phiếu] · " + name + ". Phụ trách: [Người phụ trách].",
      })),
    };
  }
  const def = (f) => f.live || f.draft,
    by = (id) => (id == null ? undefined : flows.find((f) => f.id === +id)),
    badge = (f) =>
      f.on
        ? tag("Đang chạy", "green")
        : f.live
          ? tag("Tạm dừng", "orange")
          : tag("Nháp"),
    smApp = (i) => ic(glyphs[i], tints[i]),
    pair = (r) =>
      `<div class="row">${smApp(r.app)}${I("ArrowRight", 14)}${ic(iconsA[r.steps[0]?.a ?? 0], "purple")}</div>`;
  const base = Date.parse(today),
    date = (d) => new Date(base - 86400000 * d).toISOString().slice(0, 10),
    day = (d) => date(d).split("-").reverse().slice(0, 2).join("/");
  function inRange(r) {
    return r.d >= days[0] && r.d <= days[1];
  }
  const pending = () =>
    runs.filter((r) => r.st === 1 && !r.fixed && inRange(r));
  const title = (text, tools = "", hint = "Tự động hóa") => {
    const icon=nav.find(n=>n[0]===view)?.[2] || "Workflow";
    return `<div class="heading"><div class="studio-title"><span class="studio-mark">${I(icon,22)}</span><div>
      <div class="crumb">Workflow ${I("ChevronRight",13)} ${hint}</div><h1>${text}</h1></div></div>
      <div class="tools">${tools}</div></div>`;
  };

  const glyphOptions = [
    "Folder",
    "ClipboardList",
    "BriefcaseBusiness",
    "Target",
    "Boxes",
    "Workflow",
    "Fingerprint",
    "Megaphone",
    "Zap",
    "Cable",
    "History",
    "FileCheck2",
    "Users",
    "MessageCircle",
    "BookOpen",
    "Lightbulb",
    "Network",
    "Flag",
    "FileSpreadsheet",
    "Inbox",
  ];
  const cols = [
    "Tên luồng",
    "Trạng thái",
    "Ứng dụng",
    "Lượt chạy",
    "Thư mục",
    "Người tạo",
    "Ngày tạo",
    "Sửa gần nhất",
    "Sơ đồ",
  ];
  const roleList = ["Quản trị hệ thống", "Quản trị ứng dụng", "Người dùng"];
  const appCodes = ["CRM", "KHO", "TIME", "WF", "MKT", "WEBHOOK"];
  const allIntegrations = apps.map((n, i) => ({
    n,
    code: appCodes[i],
    state: i < 5 ? "Nội bộ" : "Bản thử",
    desc: events[i].join(" • "),
    auth: i < 5 ? "Nội bộ" : "Webhook",
    owner: "system",
    created: today,
  }));
  const stamp = () =>
    new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      dateStyle: "short",
      timeStyle: "medium",
      hour12: false,
    }).format(new Date());
  const clock = () =>
    new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
  let configTab = 0,
    usersOrg = "",
    usersRole = "",
    usersState = "",
    boardId = 0,
    appScope = 0,
    chosen = [],
    marked = [],
    appIcon = "",
    pickCol = [],
    picked = [],
    advanced = {},
    sortKey = 0,
    sortAsc = true,
    filters = [],
    unreadOnly = false,
    draftIndex = 0,
    folderIcon = 0,
    actApp = 0;
  let view = "home",
    range = "7",
    days = [0, 6],
    mini = false,
    filter = "",
    q = "",
    folder = "",
    source = "",
    pg = 0,
    size = 25,
    summary = 0,
    flowFilter = "",
    editor = null,
    selected = -1,
    stepTab = 0,
    zoom = 100,
    scenario = 0,
    tested = "",
    drag = null,
    sim = [],
    diagram = [],
    diagramName = "",
    rooms = [],
    meta = [],
    revision = 0,
    preference = {},
    selectedData,
    lab,
    book,
    profile,
    flows,
    runs,
    people,
    integrations,
    usage,
    folders,
    folderIcons,
    audit,
    disabled = false,
    activeError = "";
  function readOrders() {
    const data = localStorage.getItem("vk.teamspace.preview.1");
    book = data ? bookSchema.parse(JSON.parse(data)) : seed(today);
    const raw = localStorage.getItem(LAB);
    lab = raw ? schema.parse(JSON.parse(raw)) : sample(book, today);
  }
  const buildInitial = () => {
    const start = examples
      .slice(0, 8)
      .map((e, i) => ({
        id: i,
        live: i === 7 ? null : fromTemplate(i),
        draft: i === 7 ? fromTemplate(i) : null,
        on: i < 6,
        ver: i === 7 ? 0 : i === 0 ? 3 : 1,
        old: [],
        logs: [],
        created: stamp(),
        changed: stamp(),
        owner: "manager",
      }));
    start[0].old = [
      {
        v: 2,
        def: { ...fromTemplate(0), steps: fromTemplate(0).steps.slice(0, 1) },
      },
    ];
    const past = [];
    for (let dayIndex = 0; dayIndex < 14; dayIndex++) {
      const n = [9, 12, 8, 6, 11, 7, 8, 10, 5, 11, 10, 7, 6, 6][dayIndex];
      for (let j = 0; j < n; j++) {
        const flow = (j + dayIndex) % 6,
          d = start[flow].live,
          id = past.length,
          missing = dayIndex === 0 && (j === 1 || j === 4);
        const payload = sampleEvent(
          j === 5 ? 1 : 0,
          d.cond,
          "WF-" + (1099 - id),
        );
        const result = execute(d, payload, missing);
        past.push({
          id,
          flow,
          name: d.name,
          def: clone(d),
          app: d.app,
          on: date(dayIndex),
          time: String(17 - j).padStart(2, "0") + ":15:00",
          st: result.st,
          v: start[flow].ver,
          ref: payload.ref,
          fixed: false,
          payload,
          result,
          duration: 120 + ((id * 13) % 690),
        });
      }
    }
    return {
      revision: 0,
      flows: start,
      runs: past,
      folders: [
        "Đặt hàng",
        "Giao nhận",
        "Nhân sự",
        "Mục tiêu",
        "Tiếp thị",
        "Tích hợp",
      ],
      folderIcons: {},
      usage: {},
      audit: [],
      people: [
        [
          "WF-01",
          "Quản lý mẫu",
          roleList[0],
          "Văn phòng",
          "Quản lý",
          "Đang dùng",
        ],
        [
          "WF-02",
          "Điều phối mẫu",
          roleList[1],
          "Văn phòng",
          "Điều phối",
          "Đang dùng",
        ],
        [
          "WF-03",
          "Chuyên viên mẫu",
          roleList[2],
          "Công trình",
          "Kỹ thuật",
          "Đang dùng",
        ],
      ],
      integrations: allIntegrations,
      rooms: [
        { name: "Đặt hàng và giao nhận", path: [0, 6, 1], date: stamp() },
      ],
      prefs: {},
      meta: [],
    };
  };
  function restore() {
    readOrders();
    const raw = localStorage.getItem(STORE),
      state = raw ? JSON.parse(raw) : buildInitial();
    ({
      flows,
      runs,
      people,
      integrations,
      usage,
      rooms,
      revision,
      folders,
      folderIcons,
      audit,
      meta,
    } = state);
    if (
      ![flows, runs, people, integrations, rooms, folders, audit, meta].every(
        Array.isArray,
      ) ||
      !Number.isInteger(revision) ||
      !rooms.length
    )
      throw Error("Sai cấu trúc bản lưu.");
    for (const f of flows)
      if (
        !Number.isInteger(f.id) ||
        (!f.live && !f.draft) ||
        !Array.isArray(f.old)
      )
        throw Error("Bản lưu không hợp lệ.");
    profile = state.prefs;
    preference = profile[actor] ?? {
      cols: [0, 1, 2, 3],
      read: [],
      notify: true,
      dim: false,
      apps: [0, 1, 2, 3, 4, 5],
    };
    mini = !!preference.dim;
    boardId = 0;
    diagram = rooms[0].path;
    diagramName = rooms[0].name;
    syncOrders();
  }
  function syncOrders() {
    runs = runs.filter((x) => !x.legacy);
    const seen = new Set(meta.map((m) => m.id));
    for (const [index, r] of lab.runs.entries()) {
      const found = meta.find((x) => x.id === r.id);
      const recovered = r.retry && !!found;
      const prev = found?.original || r;
      runs.push({
        id: -(index + 1),
        ref: r.source,
        on: r.on,
        flow: -1,
        legacy: r.id,
        app: 0,
        v: r.version,
        time: "",
        st:
          recovered || r.status === "Thất bại"
            ? 1
            : r.status === "Thành công"
              ? 0
              : 2,
        fixed: recovered,
        name: prev.name,
        record: prev,
      });
    }
    for (const m of meta)
      if (seen.has(m.id) && lab.runs.some((r) => r.id === m.id && r.retry))
        runs.push({ ...m.copy, legacy: m.id, record: m.copy.record });
    for (const r of runs)
      r.d = Math.round((base - Date.parse(r.on)) / 86400000);
    runs.sort(
      (a, b) =>
        a.d - b.d ||
        Number(!!b.legacy) - Number(!!a.legacy) ||
        b.time.localeCompare(a.time),
    );
  }
  function write(note = "") {
    if (disabled) throw Error("Cần tải lại dữ liệu.");
    const last = localStorage.getItem(STORE);
    ensureRevision(last ? JSON.parse(last).revision : 0, revision);
    if (note) audit.unshift({ stamp: stamp(), actor, note });
    profile[actor] = preference;
    const plain = runs
      .filter((r) => !r.legacy)
      .map((r) => ({ ...r, d: undefined }));
    localStorage.setItem(
      STORE,
      JSON.stringify({
        flows,
        runs: plain,
        people,
        integrations,
        usage,
        rooms,
        revision: revision + 1,
        folders,
        folderIcons,
        audit,
        meta,
        prefs: profile,
      }),
    );
    revision++;
  }
  function fault(e) {
    if (pop.open) pop.close();
    if (
      /thẻ khác|quota|storage|dữ liệu đã thay đổi/i.test(e.message) ||
      e.name === "QuotaExceededError"
    ) {
      disabled = true;
      host.innerHTML =
        '<div class="box pad stack" role="alert"><h2>Bản lưu đã thay đổi hoặc không ghi được</h2><p>Dữ liệu trên máy vẫn được giữ. Tải lại trước khi sửa tiếp.</p><button data-c="reload">Tải lại</button></div>';
      return;
    }
    toast(e.message || "Không thực hiện được thao tác.");
  }
  const nav = [
    ["work", "Việc của tôi", "ListChecks"],
    ["board", "Bảng báo giá", "ClipboardList"],
    ["requests", "Đề xuất", "FileCheck2"],
    ["orders", "Bàn giao đơn hàng", "Boxes"],
    ["projects", "Hồ sơ công trình", "FolderKanban"],
    ["goals", "Mục tiêu & KPI", "Target"],
    ["home", "Tổng quan", "LayoutDashboard"],
    ["flows", "Thiết kế luồng", "Workflow"],
    ["history", "Lịch sử chạy", "History"],
    ["library", "Thư viện mẫu", "LayoutGrid"],
    ["diagram", "Sơ đồ luồng", "Network"],
    ["connect", "Kết nối", "Cable"],
    ["settings", "Thiết lập", "Settings2"],
  ];
  const operations = nav.slice(0, 5).map((x) => x[0]);
  function navigation() {
    return nav
      .map(
        ([k, label, icon], i) =>
          (i === 0
            ? '<div class="cap">Công việc</div>'
            : k === "home"
              ? '<div class="cap">Tự động hóa</div>'
              : k === "connect"
                ? '<div class="cap">Quản trị</div>'
                : "") +
          B(
            `<span>${label}</span>${k === "history" && pending().length ? '<span class="count">' + pending().length + "</span>" : ""}`,
            "go:" + k,
            icon,
            "sidebtn " +
              (view === k || (view === "edit" && k === "flows") ? "on" : ""),
            `title="${label}" aria-label="${label}"`,
          ),
      )
      .join("");
  }
  const rangeSelect = () =>
    sel(
      "range",
      [
        ["1", "Hôm nay"],
        ["7", "7 ngày gần đây"],
        ["30", "30 ngày gần đây"],
        ["month", "Tháng này"],
        ["custom", "Tùy chọn"],
      ],
      range,
      "Khoảng thời gian",
    );
  function go(k, f = "", src = "", fid = "") {
    if (operations.includes(k)) {
      location.assign(link(k, "", k === "work" ? "&unit=mine" : ""));
      return;
    }
    if (view === "edit" && editor?.dirty) saveDraft();
    if (pop.open) pop.close();
    if (k === "goals") {
      const url = new URL(location.href);
      url.search = "?studio=goals&page=home&actor=" + (actor === "director" ? 2 : 0);
      window.history.pushState(window.history.state, "", url);
      window.dispatchEvent(new Event("vk-pair"));
      return;
    }
    view = k;
    pg = 0;
    filter = f;
    q = "";
    folder = "";
    source = src;
    flowFilter = fid;
    summary = 0;
    chosen = [];
    advanced = {};
    appScope = 0;
    size = k === "connect" ? 30 : k === "settings" ? 15 : 25;
    render();
    window.scrollTo(0, 0);
  }
  function render() {
    host.classList.toggle("mini", mini);
    $("app").innerHTML =
      `<div class="mobile-open">${B("Danh mục", "menu", "Menu", "quiet")}<strong>${nav.find((n) => n[0] === view)?.[1] || "Thiết kế"}</strong>${sq("Search", "search", "Tìm kiếm", "quiet")}</div><div class="layout"><aside>${navigation()}<div class="sidefoot">${B("<span>Hướng dẫn</span>", "help", "CircleHelp", "sidebtn", 'aria-label="Hướng dẫn"')}${B("<span>Thu gọn</span>", "mini", mini ? "PanelLeftOpen" : "PanelLeftClose", "sidebtn", 'aria-label="Đổi kích thước thanh bên"')}</div></aside><main id="main"></main></div>`;
    main();
  }
  function main() {
    const goalsOpen = view === "goals";
    island.toggleAttribute("data-editing", view === "edit" || goalsOpen);
    host.dataset.view = view;
    onGoals?.(goalsOpen);
    const route = new URL(location.href);
    if (!goalsOpen && route.searchParams.get("studio") === "goals") {
      for (const key of ["view","q","owner","year","level","page","type","start","end","f0","f1","f2","f3","f4","f5","f6","f7"]) route.searchParams.delete(key);
    }
    if (view === "settings" && configTab===4) route.searchParams.set("section","layout");
    else route.searchParams.delete("section");
    route.searchParams.set("studio", view === "edit" ? "flows" : view);
    if (filter) route.searchParams.set("state", filter);
    else route.searchParams.delete("state");
    if (source !== "") route.searchParams.set("source", source);
    else route.searchParams.delete("source");
    if (range !== "7") {
      route.searchParams.set("range", range);
      route.searchParams.set("days", days.join("-"));
    } else {
      route.searchParams.delete("range");
      route.searchParams.delete("days");
    }
    window.history.replaceState(window.history.state, "", route);
    if (goalsOpen) {
      showBoard?.(null,[]);
      $("main").style.padding = "0";
      $("main").innerHTML = '<slot name="goals"></slot>';
      onNotice(unread().length);
      return;
    }
    const extra = manager ? "Quản lý" : "Giám đốc · duyệt tích hợp";
    $("main").innerHTML =
      {
        home,
        flows: list,
        history,
        library,
        diagram: mapview,
        connect,
        settings,
        edit: builder,
      }[view]() +
      `<footer>${I("ShieldCheck", 16)} Dữ liệu mẫu · ${extra} · Lưu trên trình duyệt này. Không gửi tin hay gọi dịch vụ ngoài.</footer>`;
    const container = $("overviewBoard");
    showBoard?.(container,container ? studioPanels() : []);
    onNotice(unread().length);
  }
  function runId() {
    return Math.max(100, ...runs.map((x) => x.id)) + 1;
  }
  function legacyPanel(r) {
    const old = r.record;
    dialog(
      "Lượt " + r.legacy,
      `<div class="split">${status(r.st)}${tag("Đặt hàng · V" + r.v, "blue")}</div><h2>${esc(r.name)}</h2><a href="${link("orders", r.ref)}">Mở phiếu ${esc(r.ref)} ↗</a>${old.results.map((s, i) => `<div class="step ${s.error ? "bad" : ""}"><b>${i + 1}. ${esc(s.label)} · ${esc(s.recipient)}</b><small>${esc(s.body)}</small><small>${s.error ? "Thiếu người nhận chuyển việc" : s.done ? "Hoàn tất" : "Đã chuyển"}</small></div>`).join("")}<p class="muted">${esc(old.reason)}</p>${r.fixed ? '<div class="notice green">Đã khắc phục. Dữ liệu gốc vẫn được giữ.</div>' : r.st === 1 && manager ? B("Thử lại bước lỗi", "orderRetry:" + r.id, "RotateCcw", "primary") : ""}<a href="${orderUrl(old.flow)}">Mở cấu hình đơn hàng</a>`,
      true,
    );
  }
  async function retryOrder(id) {
    const r = runs.find((x) => x.id === id);
    if (!r?.legacy || r.fixed || r.st !== 1) throw Error("Đã xử lý lượt này.");
    const save = () => {
      const state = localStorage.getItem(STORE);
      ensureRevision(state ? JSON.parse(state).revision : 0, revision);
      const raw = localStorage.getItem(LAB),
        s = raw ? schema.parse(JSON.parse(raw)) : lab;
      const updated = apply(
        s,
        { kind: "retry", id: r.legacy },
        actor,
        today,
        lab.rev,
      );
      const result = updated.runs.find((x) => x.id === r.legacy);
      meta.push({
        id: r.legacy,
        original: clone(r.record),
        copy: {
          ...r,
          id: runId(),
          on: today,
          time: clock(),
          st: 0,
          record: result,
        },
      });
      write("Phục hồi bước lỗi " + r.ref + " · V" + r.v);
      localStorage.setItem(LAB, JSON.stringify(updated));
      lab = updated;
      syncOrders();
      pop.close();
      render();
      toast("Đã khắc phục và giữ lượt gốc.");
    };
    if (navigator.locks) await navigator.locks.request(LAB, save);
    else save();
  }

  const add = () => (!manager ? "" : B("Thêm luồng", "new", "Plus", "primary")),
    counts = (rs) => [
      rs.length,
      ...states.map((_, i) => rs.filter((r) => r.st === i).length),
    ];
  const color = ["#2466c4", "#0c937b", "#ce4e5d", "#ce8319"];
  function chart(data, k = -1) {
    let big = k === -1,
      w = big ? 560 : 105,
      h = big ? 143 : 38,
      pad = big ? 28 : 3,
      top = big ? 10 : 3,
      m = Math.max(...(big ? data.flat() : data.map((a) => a[k])), 1),
      fig = big ? Math.ceil(m / 4) * 4 : m,
      L = (i) =>
        pad + (w - pad - 6) * (data.length === 1 ? 0.5 : i / (data.length - 1)),
      Y = (v) => top + (h - top - 4) * (1 - v / fig);
    let out = big
      ? Array.from(
          { length: 5 },
          (_, i) =>
            `<path d="M${pad} ${Y((fig * i) / 4)}H${w - 6}" stroke="#e3eaf1" stroke-dasharray="4 4"/><text x="2" y="${Y((fig * i) / 4) + 4}" fill="#6b7e98" font-size="11">${(fig * i) / 4}</text>`,
        ).join("")
      : "";
    for (let i of big ? [1, 3, 2] : [k]) {
      let pts = data.map((x, j) => [L(j), Y(x[i])]);
      if (!big && pts.length === 1)
        pts = [
          [2, pts[0][1]],
          [101, pts[0][1]],
        ];
      let d = "M" + pts.map((p) => p.join(",")).join(" L");
      out += `<path d="${d} L${pts.at(-1)[0]} ${h} H${pts[0][0]}Z" fill="${color[i]}" opacity="${big ? (i === 1 ? 0.07 : 0) : 0.08}"/><path d="${d}" fill="none" stroke="${color[i]}" stroke-linecap="round" stroke-linejoin="round" stroke-width="${big ? 2.6 : 2}"/>`;
      if (big)
        out += pts
          .map(
            ([x, y], n) =>
              `<circle cx="${x}" cy="${y}" r="3.5" fill="white" stroke="${color[i]}" stroke-width="2"><title>${day(days[1] - n)} · ${states[i - 1]} · ${data[n][i]}</title></circle>`,
          )
          .join("");
    }
    if (big)
      out += data
        .map((v, i) =>
          i % Math.ceil(data.length / 7) === 0
            ? `<text x="${L(i)}" text-anchor="middle" y="164" font-size="11" fill="#59708c">${day(days[1] - i)}</text>`
            : "",
        )
        .join("");
    return `<svg viewBox="-2 0 ${w + 20} ${h + (big ? 26 : 0)}" class="${big ? "chart" : ""}" role="img" aria-label="${big ? "Lượt chạy theo ngày" : "Xu hướng"}">${out}</svg>`;
  }
  function applicationLinks() {
    const items = apps.flatMap((name,i)=>{
      if (source !== "" && i !== +source) return [];
      const selected = flows.filter(f => def(f).app===i);
      const samples = examples.filter(e => e[1]===i).length;
      const active = selected.filter(f=>f.on).length;
      const amount = runs.filter(r=>r.app===i && inRange(r)).length;
      const record = integrations.findIndex(t => t.code === appCodes[i]);
      return [`<tr>
        <td><div class="row">${smApp(i)}<b>${name}</b></div></td>
        <td>${B(active+" / "+selected.length+" luồng", "sourceFlows:"+i, "", "link")}</td>
        <td>${B(amount+" lượt", "appRuns:"+i, "", "link")}</td>
        <td>${B(samples+" mẫu", "sourceSamples:"+i, "", "link")}</td>
        <td>${record<0 ? "—" : B("Kết nối", "int:"+record, "Cable", "link")}</td></tr>`];
    });
    return tbl(["Ứng dụng","Đang bật / Tổng","Lượt trong kỳ","Mẫu tự động","Chi tiết"],items.join(""));
  }

  function studioPanels() {
    const {current, pending:issues, rank, span} = windowSummary(runs,days[0],days[1],source,apps.length);
    const series=Array.from({length:span},(_,i)=>counts(current.filter(r=>r.d===days[1]-i)));
    const availability=flowSummary(flows.filter(f=>inApplication(def(f),source)));
    const selected = issues.length ? issues : current;
    const empty = '<div class="studio-empty">'+I("Inbox",25)+'<p>Không có lượt chạy trong khoảng đã chọn.</p>'+B("Xem 7 ngày gần đây","scopeReset","RotateCcw","link")+"</div>";
    const dateLabel=day(days[1])+" – "+day(days[0]);
    return [
      {id:"trend", title:"Lượt chạy theo ngày", width:4,
        html:`<section class="box pad"><div class="split"><h2>Lượt chạy theo ngày</h2><small>${dateLabel}</small></div>
          ${current.length ? '<div class="studio-chart">'+chart(series)+'</div><div class="legend">'+["Thành công", "Thất bại", "Dừng theo điều kiện"].map((x,i)=>'<span><i class="dot" style="background:'+color[i+1]+'"></i>'+x+'</span>').join("")+'</div>' : empty}</section>`},
      {id:"sources",title:"Ứng dụng khởi tạo",width:2,
        html:`<section class="box pad"><h2>Ứng dụng khởi tạo</h2><div class="appstats">${rank.map(({app:i,count:v,pending})=>B(
          `<div class="split"><span>${apps[i]}</span><b>${v}</b></div><div class="bar"><i style="width:${100*v/current.length}%;background:${["#2465b7","#bb8436","#138474","#7c68bd","#477aa1","#37627d"][i]}"></i></div>`,
          "appRuns:"+i,"","flat",'title="Mở lịch sử · '+pending+' lượt cần xử lý"')).join("") || empty}</div></section>`},
      {id:"recent", title:"Lịch sử ưu tiên",width:6,
        html:`<section class="box"><div class="split tablehead"><h2>${issues.length ? "Cần xử lý trước" : "Lượt gần nhất"}</h2>${B("Xem lịch sử","go:history","ArrowRight","link")}</div>${selected.length ? runRows(selected.slice(0,4)) : empty}</section>`},
      {id:"links",title:"Liên kết ứng dụng",width:4,
        html:`<section class="box"><div class="split tablehead"><h2>Liên kết ứng dụng</h2><small>${dateLabel}</small></div>${applicationLinks()}</section>`},
      {id:"flows",title:"Tình trạng luồng",width:2,
        html:`<section class="box pad"><h2>Tình trạng luồng</h2><div class="studio-list">${[
          ["","Tất cả luồng",availability.total,"Workflow"],["on","Đang chạy",availability.on,"Play"],
          ["off","Tạm dừng",availability.off,"Pause"],["draft","Có bản nháp",availability.draft,"Pencil"]
        ].map(([mode,name,n,icon])=>B('<span class="grow">'+name+'</span><strong>'+n+'</strong>',"homeFlows:"+mode,icon,"quiet")).join("")}</div><small>Một luồng đang chạy có thể có bản nháp.</small></section>`},
    ];
  }

  function home() {
    const {current, before, pending:bad, span, rate} = windowSummary(runs,days[0],days[1],source,apps.length);
    const now=counts(current), old=counts(before);
    const series=Array.from({length:span},(_,i)=>counts(current.filter(r=>r.d===days[1]-i)));
    const picker=sel("source",[["","Tất cả ứng dụng"],...apps.map((name,i)=>[i,name])],source,"Nguồn khởi tạo");
    return title("Tổng quan",picker+rangeSelect()+add()) +
      `<div class="stack studio-home">
        <div class="hero studio-hero">
          <div class="studio-rate" style="--success:${rate??0}%" aria-label="Tỷ lệ thành công"><strong>${rate===null?"—":rate.toLocaleString("vi-VN")+"%"}</strong></div>
          <div class="grow"><div class="studio-kicker">${source===""?"Hiệu suất tự động hóa":apps[+source]}</div>
            <h2>${bad.length ? bad.length + " lượt chạy cần xử lý" : now[0] ? "Không còn lỗi cần xử lý" : "Chưa có lượt chạy"}</h2>
            <p>${bad.length ? esc(bad[0].ref+" · "+bad[0].name) : "Từ "+day(days[1])+" đến "+day(days[0])} </p>
          </div>
          <svg aria-hidden="true" class="studio-lines" viewBox="0 0 342 96" fill="none">
            <path d="M2 54H76Q94 54 94 36V31Q94 13 112 13H201Q219 13 219 31V44Q219 62 237 62H340 M6 82H151Q169 82 169 64V51Q169 33 187 33H314" stroke="currentColor" stroke-width="1.5"/>
            <g fill="#ffdb94"><circle cx="94" cy="36" r="4"/><circle cx="169" cy="65" r="4"/><circle cx="271" cy="33" r="4"/></g>
            <circle r="12" cx="219" cy="33" fill="#ffdc9e"/><path d="m213 33 4 4 8-9" stroke="#173956" stroke-width="2"/>
          </svg>
          <div class="studio-ratio"><b>${now[1]} / ${now[0]}</b><span>Lượt thành công</span></div>
          ${B(bad.length?"Xem lỗi cần xử lý":"Xem lịch sử", "go:history:"+(bad.length?"pending":""), "ArrowUpRight","gold")}
        </div>
        <div class="cards">${now.slice(0,4).map((v,i)=>{
          const delta = old[i] && days[1] + span < 14 ? Math.round((v-old[i])/old[i]*100) : null;
          return B(`<div class="row">${ic(["Activity","CircleCheck","CircleAlert","CirclePause"][i],["blue",...colors][i])}${["Tổng lượt chạy","Thành công","Thất bại","Dừng có điều kiện"][i]}</div>
            <div class="stat"><strong class="num">${v}</strong>${chart(series,i)}</div>
            <small>${delta===null ? "Chưa đủ dữ liệu so sánh" : (delta>0?"↑ ":delta<0?"↓ ":"")+Math.abs(delta)+"% so với kỳ trước"}</small>`,
            "go:history:"+(i?i-1:""),"","metric box");
        }).join("")}</div>
        <div class="tools studio-shortcuts">${B("Đang chờ · "+now[4],"go:history:3","Clock3","link")}${B("Đã dừng · "+now[5],"go:history:4","Pause","link")}
        ${B("Hồ sơ đặt hàng","go:orders","Boxes","link")}</div>
        <div id="overviewBoard"></div>
      </div>`;
  }
  function errorText(r) {
    return r.legacy
      ? "Chuyển việc chưa thành công"
      : r.result?.out.find((x) => !x.ok)?.note || "Kiểm tra người nhận";
  }
  function runRows(rows) {
    return tbl(
      ["Luồng / mã phiếu", "Thời điểm", "Trạng thái", "Chi tiết", ""],
      rows
        .map(
          (r) =>
            `<tr><td>${B(esc(r.name), "run:" + r.id, "", "link title")}<small>${esc(r.ref)} · V${r.v} · ${r.legacy && !r.record?.retry ? esc(r.legacy) : "#" + (r.id + 1001)}</small></td><td>${day(r.d)} · ${r.time}</td><td>${status(r.st)}${r.fixed ? "<small>Đã khắc phục</small>" : ""}</td><td class="desktop">${r.st === 1 ? errorText(r) : apps[r.app]}</td><td>${B(r.st === 1 && !r.fixed ? "Xử lý" : "Chi tiết", "run:" + r.id, "ChevronRight", "link")}</td></tr>`,
        )
        .join(""),
    );
  }
  function pager(n) {
    let pages = Math.max(1, Math.ceil(n / size));
    pg = Math.min(pages - 1, pg);
    return `<div class="split tablefoot"><span>${n ? pg * size + 1 : 0}–${Math.min(n, (pg + 1) * size)} / ${n} dòng</span><div class="row">${sel("size", [15, 25, 30, 50, 100], size, "Số dòng mỗi trang")}${[
      ["ChevronsLeft", 0],
      ["ChevronLeft", pg - 1],
      ["ChevronRight", pg + 1],
      ["ChevronsRight", pages - 1],
    ]
      .map(([k, t], i) =>
        B(
          "",
          "pg:" + t,
          k,
          "sq",
          `aria-label="${["Đầu", "Trước", "Sau", "Cuối"][i]}" ${t === pg || t < 0 || t >= pages ? "disabled" : ""}`,
        ),
      )
      .join("")}</div></div>`;
  }
  function historyMatches(state) {
    return runs.filter(r=>inRange(r) && inApplication(r,source)
      && (flowFilter==="" || +flowFilter===r.flow)
      && matchesState(r,state)
      && fold(r.name+" "+(r.legacy||"")+" "+r.ref+" "+(r.id+1001)).includes(fold(q)));
  }
  function history() {
    const a=historyMatches(filter), foot=pager(a.length);
    return (
      title("Lịch sử chạy", B("Tổng quan","backOverview","LayoutDashboard") + rangeSelect()) +
      `<div class="stack">${runStates()}<div class="split pack">${tab(["Chi tiết", "Tổng hợp"], summary, "summary")}<small>${a.length} lượt · ${day(days[1])} đến ${day(days[0])}</small></div><div class="box"><div class="tools tablehead">${find("q", "Tên luồng, mã phiếu, mã lượt…", q)}${sel("filter", [["", "Mọi trạng thái"], ["pending", "Cần xử lý"], ...states.map((x, i) => [i, x])], filter, "Lọc kết quả")}${sel("source", [["", "Mọi ứng dụng"], ...apps.map((x, i) => [i, x])], source, "Nguồn")}${B("Bỏ lọc", "go:history", "", "link")}</div>${flowFilter !== "" ? '<div class="tablehead">' + tag("Luồng · " + (flowFilter === "-1" ? "Đặt hàng" : def(by(flowFilter)).name), "blue") + "</div>" : ""}${
        summary
          ? tbl(
              [
                "Tên luồng",
                "Tổng",
                "Thành công",
                "Lỗi",
                "Dừng điều kiện",
                "Chờ",
                "Đã dừng",
              ],
              [...flows, { id: -1, live: { name: "Sổ đặt hàng" } }]
                .map((f) => {
                  let r = a.filter((x) => x.flow === f.id);
                  return r.length
                    ? `<tr><td>${B(esc(def(f).name), "only:" + f.id, "", "link title")}</td>${counts(
                        r,
                      )
                        .map(
                          (v, i) =>
                            '<td><span class="mobile">' +
                            [
                              "Tổng ",
                              "Thành công ",
                              "Lỗi ",
                              "Theo điều kiện ",
                              "Chờ ",
                              "Dừng ",
                            ][i] +
                            "</span>" +
                            v +
                            "</td>",
                        )
                        .join("")}</tr>`
                    : "";
                })
                .join(""),
            )
          : runRows(a.slice(pg * size, (pg + 1) * size)) + foot
      }</div></div>`
    );
  }

  function oldList() {
    return `<details class="box"><summary class="pad" style="cursor:pointer"><b>Đặt hàng · ${lab.flows.length} luồng theo phiếu</b> · Sổ bàn giao hiện có</summary>${tbl(
      ["Tên luồng", "Phiên bản", "Trạng thái", ""],
      lab.flows
        .map((f) => {
          const d = live(f) || f.draft;
          return `<tr><td><a href="${orderUrl(f.id)}">${esc(d.name)}</a><small>${stages[d.event]} → ${esc(d.actions.join(", "))}</small></td><td>${live(f) ? "V" + live(f).version : "Chưa bật"} ${f.draft ? " · Có nháp" : ""}</td><td>${tag(f.enabled ? "Đang chạy" : "Chưa bật", f.enabled ? "green" : "orange")}</td><td><a class="teamlink" href="${orderUrl(f.id)}">Mở cấu hình ↗</a></td></tr>`;
        })
        .join(""),
    )}</details>`;
  }
  function sanitizeFolder(x) {
    return x.trim().replace(/\s+/g, " ");
  }
  function cell(f, i) {
    const d = def(f);
    return [
      d.name || "Chưa đặt tên",
      f.on ? "Đang chạy" : f.live ? "Tạm dừng" : "Nháp",
      apps[d.app],
      runs.filter((r) => r.flow === f.id).length,
      d.folder,
      f.owner === "director" ? "Giám đốc" : "Quản lý",
      f.created || "—",
      f.changed || f.created || "—",
      rooms
        .filter((r) => r.path.includes(f.id))
        .map((r) => r.name)
        .join(", ") || "—",
    ][i];
  }
  function rows(ignoreState = false) {
    return flows
      .filter((f) => {
        const d = def(f);
        return (
          (!folder || d.folder === folder) &&
          (ignoreState || !filter ||
            (filter === "draft"
              ? !!f.draft
              : filter === "on"
                ? f.on
                : f.live && !f.on)) &&
          (!source || +source === d.app) &&
          fold(d.name + " " + apps[d.app] + " " + d.folder).includes(fold(q)) &&
          Object.entries(advanced).every(
            ([k, v]) => !v || fold(cell(f, +k)).includes(fold(v)),
          )
        );
      })
      .sort(
        (a, b) =>
          String(cell(a, sortKey)).localeCompare(
            String(cell(b, sortKey)),
            "vi",
            { numeric: true },
          ) * (sortAsc ? 1 : -1),
      );
  }
  function quickStates(list, current) {
    return '<div class="studio-states" role="group" aria-label="Lọc nhanh">'+list.map(([id,label,n,tone]) =>
      B('<i class="dot '+tone+'"></i>'+label+'<b>'+n+'</b>',"quickState:"+id,"","quiet",
        'aria-pressed="'+(current===id)+'"')).join("")+'</div>';
  }
  function flowStates() {
    const count = flowSummary(rows(true));
    return quickStates([["","Tất cả",count.total,"blue"],["on","Đang chạy",count.on,"green"],
      ["off","Tạm dừng",count.off,"orange"],["draft","Có bản nháp",count.draft,"purple"]],filter);
  }
  function runStates() {
    const items = historyMatches("");
    return quickStates([["","Tất cả",items.length,"blue"],
      ["pending","Cần xử lý",items.filter(r=>matchesState(r,"pending")).length,"red"],
      ["3","Đang chờ",items.filter(r=>r.st===3).length,"orange"],
      ["0","Thành công",items.filter(r=>r.st===0).length,"green"]],filter);
  }
  function librarySources() {
    const results=examples.map((_,i)=>fromTemplate(i)).filter(d=>fold(d.name+" "+events[d.app][d.ev]+" "+apps[d.app]).includes(fold(q)));
    const stats=apps.map((app,i)=>[String(i),app,results.filter(d=>d.app===i).length,tints[i]]);
    return quickStates([["","Tất cả",results.length,"blue"],...stats], source);
  }
  function sourceRecord(item) {
    return appCodes.indexOf(item.code);
  }
  function layoutSettings() {
    return `<div class="box pad split"><div><h2>Bố cục Tổng quan</h2>
      <p class="muted">Chọn Bố cục để chỉnh bảng của bạn. ${manager?"Chọn Thiết lập → Sửa bố cục mặc định để đặt mẫu chung. ":""}Tùy chọn chỉ lưu trên trình duyệt này.</p>
      </div>${B("Mở Tổng quan","go:home","ArrowUpRight","link")}</div><div id="overviewBoard"></div>`;
  }

  function list() {
    const fs = rows(),
      foot = pager(fs.length),
      keys = preference.cols;
    const tools = manager
      ? B("Nhập dữ liệu", "import", "Upload") +
        B("Dùng mẫu", "go:library", "LayoutGrid") +
        add()
      : "";
    const headers = keys.map((i) =>
      B(
        cols[i] + (i === sortKey ? (sortAsc ? " ↑" : " ↓") : ""),
        "sort:" + i,
        "",
        "link",
      ),
    );
    const bulk = chosen.length
      ? `<div class="tools toolbar blue"><b>Đã chọn ${chosen.length}</b>${B("Bỏ chọn", "unmark")}${B("Di chuyển", "bulkMove", "Folder")}${B("Xóa", "bulkDrop", "Trash2", "danger")}</div>`
      : "";
    return (
      title("Thiết kế luồng", tools) +
      `<div class="stack">${flowStates()}${oldList()}<div class="rail">
 <div class="folders box"><div class="cap">Thư mục</div>${["", ...folders].map((x, i) => B(esc(x || "Tất cả"), "folder:" + i, i ? glyphOptions[folderIcons[x] || 0] || "Folder" : "Layers", "sidebtn " + (x === folder ? "on" : ""))).join("")}${manager ? B("Thêm thư mục", "folderNew", "FolderPlus", "link") + (folder ? B("Sửa thư mục", "folderEdit", "Pencil", "link") : "") : ""}</div>
 <div class="box"><div class="tools tablehead">${find("q", "Tìm tên luồng…", q)}${sel(
   "filter",
   [
     ["", "Mọi trạng thái"],
     ["on", "Đang chạy"],
     ["off", "Tạm dừng"],
     ["draft", "Có bản nháp"],
   ],
   filter,
   "Trạng thái",
 )}${sel("source", [["", "Mọi ứng dụng"], ...apps.map((x, i) => [i, x])], source, "Ứng dụng")}${sq("RotateCcw", "refresh", "Làm mới")}${sq("Download", "export", "Xuất Excel")}${sq("Columns3", "cols", "Tùy chỉnh cột")}${sq("SlidersHorizontal", "filter", "Lọc nâng cao", Object.values(advanced).some(Boolean) ? "activefilter" : "")}${B("Bỏ lọc", "go:flows", "", "link")}</div>${bulk}
 ${tbl(
   [...headers, ""],
   fs
     .slice(pg * size, (pg + 1) * size)
     .map(
       (f) =>
         `<tr>${keys.map((i) => `<td>${i === 0 ? `<div class="row">${manager ? `<input type="checkbox" aria-label="Chọn ${esc(cell(f, 0))}" data-pick="${f.id}" ${chosen.includes(f.id) ? "checked" : ""}>` : ""}${smApp(def(f).app)}<div>${B(esc(cell(f, 0)), "flow:" + f.id, "", "link title")}<small>${esc(def(f).folder)} · ${f.live ? "V" + f.ver : "Chưa áp dụng"}${f.live && f.draft ? " · Có bản nháp" : ""}</small></div></div>` : i === 1 ? badge(f) : i === 3 ? B(cell(f, i) + " lượt", "allRuns:" + f.id, "", "link") : esc(cell(f, i))}</td>`).join("")}<td>${sq("Ellipsis", "flow:" + f.id, "Thao tác với luồng", "quiet")}</td></tr>`,
     )
     .join(""),
 )}${foot}</div></div></div>`
    );
  }
  function download(name, data) {
    const href = URL.createObjectURL(
      new Blob([writeXlsx([{ name: "Workflow", rows: data }])], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    const a = document.createElement("a");
    a.href = href;
    a.download = name + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }
  function reviewControls() {
    const choices = Array.from(pop.querySelectorAll("[data-duplicate]"));
    const all = $("allDuplicates");
    const granted = choices.filter((item) => item.checked).length;
    const selected = marked.length - choices.length + granted;
    if (all) {
      all.checked = granted === choices.length;
      all.indeterminate = granted > 0 && granted < choices.length;
    }
    $("reviewTotal").textContent =
      "Sẽ nhập " + selected + "/" + marked.length + " dòng" +
      (selected < marked.length ? " · Bỏ qua " + (marked.length - selected) : "");
    pop.querySelector('[data-c="importOK"]').disabled = selected === 0;
  }
  async function readBatch(input) {
    const file = input.files[0];
    const current = () =>
      pop.open && $("batch") === input && input.files[0] === file;
    warn("");
    if (!file || file.size > 2 * 1024 * 1024)
      return warn("Chọn tệp Excel hoặc CSV tối đa 2 MB.");
    let batch;
    try {
      const positions = [];
      const sheets = await readSheets(file.name, await file.arrayBuffer(), false, positions);
      if (!current()) return;
      const names = flows.flatMap((f) =>
        [f.live?.name, f.draft?.name].filter(Boolean),
      );
      batch = reviewBatch(
        sheets[0]?.rows ?? [],
        names,
        examples.map((x) => x[0]),
        positions,
      );
    } catch (e) {
      if (current()) {
        input.value = "";
        warn(e.message);
      }
      return;
    }
    marked = batch;
    const count = batch.filter(needsReview).length;
    const intro = count
      ? `<div class="notice orange"><b>${count} dòng trùng tên</b><br>Đánh dấu dòng muốn nhập thêm. Các dòng còn lại có tên trùng sẽ được bỏ qua. Luồng cũ giữ nguyên.</div>` +
        (count > 1
          ? '<label class="row review-pick"><input type="checkbox" id="allDuplicates">Nhập cả ' + count + ' dòng trùng</label>'
          : "")
      : "";
    const rows = batch.map((r, i) => {
      const warning = [
        r.existingName !== undefined ? "Đã có luồng “" + esc(r.existingName) + "”" : "",
        r.previousLine !== undefined ? "Trùng với dòng " + r.previousLine + " trong tệp" : "",
      ].filter(Boolean).join(" · ");
      return `<li class="review-line${warning ? " has-match" : ""}">
        <span class="review-number">Dòng ${r.line}</span>
        <div><b>${esc(r.name)}</b><small>${esc(r.folder)} · ${esc(examples[r.idx][0])}</small>
        ${warning ? `<div id="match-${i}">${warning}</div>
        <label class="row review-pick"><input type="checkbox" data-duplicate="${i}" aria-describedby="match-${i}" aria-label="Vẫn nhập dòng ${r.line} thành bản nháp riêng">Vẫn nhập thành bản nháp riêng</label>` : ""}</div>
      </li>`;
    });
    dialog(
      "Xem trước " + batch.length + " luồng nháp",
      intro + '<ul class="review-list">' + rows.join("") + "</ul>" +
      '<div class="actions review-footer"><strong role="status" id="reviewTotal"></strong>' +
      B("Hủy", "close") + B("Nhập bản nháp", "importOK", "Check", "primary") + "</div>",
    );
    reviewControls();
    pop.querySelector(".head button")?.focus({ preventScroll: true });
  }
  function folderForm(edit) {
    dialog(
      edit ? "Sửa thư mục" : "Thêm thư mục",
      field(
        "Tên thư mục *",
        `<input id="fn" maxlength="50" value="${esc(edit ? folder : "")}">`,
      ) +
        `<div class="swatch">${glyphOptions.map((x, j) => sq(x, "glyph:" + j, "Biểu tượng " + (j + 1), j === folderIcon ? "activefilter" : "")).join("")}</div>${edit && folder !== "Chưa phân loại" ? B("Xóa thư mục", "removeFolder", "Trash2", "danger") : ""}` +
        modalEnd("folderSave:" + (edit ? 1 : 0), "Lưu"),
    );
  }
  function renameFolder(from, to) {
    for (const f of flows)
      for (const d of [f.live, f.draft])
        if (d && d.folder === from) d.folder = to;
    if (!folders.includes(to)) folders.push(to);
    if (from && from !== to) {
      folders = folders.filter((x) => x !== from);
      delete folderIcons[from];
    }
  }
  function columns() {
    dialog(
      "Tùy chỉnh cột",
      '<p class="muted">Kéo dòng để sắp xếp hoặc dùng mũi tên. Tên luồng luôn ở đầu.</p>' +
        find("cq", "Tìm cột") +
        `<div class="prefs">${[...pickCol, ...cols.map((_, j) => j).filter((j) => !pickCol.includes(j))].map((j) => `<div class="split version" data-col="${j}" draggable="${j > 0 && pickCol.includes(j)}"><label><input type="checkbox" data-column="${j}" ${j === 0 ? "disabled" : ""} ${pickCol.includes(j) ? "checked" : ""}>${cols[j]}</label>${j > 0 && pickCol.includes(j) ? '<div class="row">' + sq("ArrowUp", "column:" + j + ":-1", "Lên") + sq("ArrowDown", "column:" + j + ":1", "Xuống") + "</div>" : ""}</div>`).join("")}</div>` +
        B("Mặc định", "resetCols", "", "link") +
        modalEnd("colsOK", "Lưu theo vai trò"),
    );
  }
  function advancedForm() {
    dialog(
      "Bộ lọc nâng cao",
      `<small>Kết hợp các tiêu chí chứa từ đã nhập.</small>${[0, 2, 5, 6, 1, 8].map((k) => field(cols[k], `<input id="adv${k}" value="${esc(advanced[k] || "")}" maxlength="80">`)).join("")}` +
        B("Bỏ lọc", "go:flows", "", "link") +
        modalEnd("filterOK", "Áp dụng"),
    );
  }
  function setFolder(id, name) {
    const f = by(id);
    if (f.live) f.live.folder = name;
    if (f.draft) f.draft.folder = name;
    f.changed = stamp();
  }
  function beforePublish() {
    const f = by(editor.id),
      d = editor.d;
    const old = f?.live;
    const diff = old
      ? [
          ["Tên luồng", old.name, d.name],
          ["Nguồn", apps[old.app], apps[d.app]],
          ["Sự kiện", events[old.app][old.ev], events[d.app][d.ev]],
          ["Điều kiện", conditionsText(old), conditionsText(d)],
          ["Hành động", actionText(old), actionText(d)],
        ].filter((x) => x[1] !== x[2])
      : [];
    const changes = diff
      .map(
        (x) =>
          `<div class="notice orange"><b>${x[0]}</b><div>${esc(x[1])}</div>→ ${esc(x[2])}</div>`,
      )
      .join("");
    confirmIt(
      "Áp dụng bản mẫu V" + ((f?.ver || 0) + 1) + "?",
      `<b>${esc(d.name)}</b>${changes || describe(d)}<div class="notice blue">Bản mới chỉ nhận sự kiện mẫu sau khi bật. Các lượt đã tiếp nhận giữ nguyên phiên bản. Không gửi ra ngoài.</div>`,
      "publishOK",
      "Áp dụng mẫu",
    );
  }
  function conditionsText(d) {
    return (
      [
        d.cond ? conds[d.cond] : "",
        ...(d.checks || []).map(
          (t) =>
            fields[t.field] +
            " " +
            operators[t.op] +
            " " +
            (t.op >= 6 ? "" : t.value),
        ),
      ]
        .filter(Boolean)
        .join(d.any ? " HOẶC " : " VÀ ") || "Luôn chạy"
    );
  }
  function actionText(d) {
    return d.steps
      .map(
        (x) =>
          (x.otherwise ? "Sai" : "Đúng") +
          " · " +
          acts[x.a] +
          " → " +
          (x.person || to[x.g]) +
          " · " +
          x.body,
      )
      .join(" / ");
  }
  function checkForm() {
    const d = editor.d;
    filters = clone(d.checks || []);
    actApp = d.any ? 1 : 0;
    drawChecks();
  }
  function drawChecks() {
    dialog(
      "Điều kiện nâng cao",
      `<p class="muted">Điều kiện chính · ${conds[editor.d.cond]}. Các điều kiện bổ sung sẽ dùng chung phép ghép.</p>${sel(
        "join",
        [
          [0, "VÀ · tất cả cùng đúng"],
          [1, "HOẶC · ít nhất một đúng"],
        ],
        actApp,
        "Phép ghép",
      )}${filters
        .map(
          (x, j) =>
            `<div class="box pad stack">${field(
              "Trường",
              sel(
                "field" + j,
                fields.map((s, k) => [k, s]),
                x.field,
                "Trường",
              ),
            )}${field(
              "So sánh",
              sel(
                "op" + j,
                operators.map((s, k) => [k, s]),
                x.op,
                "So sánh",
              ),
            )}${x.op < 6 ? field("Giá trị", `<input id="test${j}" maxlength="120" value="${esc(x.value)}">`) : ""}${B("Xóa điều kiện", "minusCheck:" + j, "Trash2", "link")}</div>`,
        )
        .join(
          "",
        )}${filters.length < 10 ? B("Thêm điều kiện", "plusCheck", "Plus") : ""}` +
        modalEnd("applyChecks", "Áp dụng"),
    );
  }
  function readChecks() {
    actApp = +$("join").value;
    filters = filters.map((_, j) => ({
      field: +$("field" + j).value,
      op: +$("op" + j).value,
      value: $("test" + j)?.value || "",
    }));
  }
  function currentEvent() {
    const d = editor.d;
    return { ...sampleEvent(scenario, d.cond), ...selectedData };
  }
  function testDraft() {
    const d = editor.d;
    stepTab = 2;
    sim = [];
    tested = "invalid";
    activeError = validate(d);
    if (!activeError) {
      const data = currentEvent(),
        result = execute(d, data, scenario === 2);
      tested = result.st === 0 ? "ok" : result.st === 2 ? "stop" : "missing";
      sim = [
        [events[d.app][d.ev], "Đã nhận " + data.ref],
        [conditionsText(d), result.pass ? "Đúng" : "Sai"],
      ];
      for (const x of result.out) {
        const a = d.steps[x.index];
        sim.push([
          acts[a.a] + " → " + (a.person || to[a.g]),
          x.note + " · " + x.body,
        ]);
      }
    }
    main();
    focusConfig();
  }
  function payloadForm(p) {
    return `<div class="two">${["Mã phiếu", "Người phụ trách", "Số lượng", "Đã giao", "Nguồn", "Người duyệt", "Mã sự kiện"].map((k, j) => field(k, `<input id="data${j}" maxlength="50" value="${esc([p.ref, p.owner, p.qty, p.delivered, p.source, p.approver, p.key][j])}">`)).join("")}${field(
      "Thanh toán",
      sel(
        "paid",
        [
          [0, "Chưa thu"],
          [1, "Đã thu"],
        ],
        Number(p.paid),
        "Trạng thái",
      ),
    )}</div>`;
  }
  function getData() {
    const [ref, owner, q, d, source, approver, key] = Array.from(
      { length: 7 },
      (_, j) => $("data" + j).value.trim(),
    );
    const res = eventData.safeParse({
      ref: ref.toUpperCase(),
      owner,
      qty: Number(q),
      delivered: Number(d),
      source,
      approver,
      key: key.toUpperCase(),
      paid: $("paid").value === "1",
    });
    if (!res.success || !d || !q)
      throw Error(
        "Kiểm tra mã phiếu, mã sự kiện và số lượng đã giao. Chỉ dùng chữ, số, dấu - hoặc _ cho mã.",
      );
    return res.data;
  }
  function emitForm(id) {
    const f = by(id),
      d = f.live;
    dialog(
      "Tạo sự kiện mẫu",
      `<strong>${esc(d.name)} · V${f.ver}</strong><div class="notice blue">${apps[d.app]} · ${events[d.app][d.ev]}. Không gửi dữ liệu thật. Mỗi mã tiếp nhận chỉ tạo một lượt.</div>${field("Mã tiếp nhận duy nhất", `<input id="receipt" maxlength="45" value="EV-${runId() + 1001}">`)}${payloadForm(sampleEvent(0, d.cond))}${field(
        "Cách xử lý",
        sel(
          "mode",
          [
            [0, "Xử lý ngay"],
            [1, "Đưa vào hàng chờ"],
            [2, "Mô phỏng lỗi người nhận"],
          ],
          0,
          "Cách xử lý",
        ),
      )}` + modalEnd("emitOK:" + id, "Tiếp nhận"),
      true,
    );
  }
  function receive(f) {
    const p = getData(),
      token = $("receipt").value.trim().toUpperCase(),
      mode = +$("mode").value;
    if (!/^[A-Z0-9_-]{2,45}$/.test(token))
      return warn("Kiểm tra mã tiếp nhận.");
    if (!f?.on || !f.live) return warn("Luồng đang dừng.");
    if (runs.some((r) => r.receipt === eventKey(f.id, token)))
      return warn("Đã tiếp nhận mã này. Không tạo lượt trùng.");
    const r = {
      id: runId(),
      flow: f.id,
      name: f.live.name,
      def: clone(f.live),
      v: f.ver,
      payload: p,
      receipt: eventKey(f.id, token),
      on: today,
      d: 0,
      app: f.live.app,
      ref: p.ref,
      time: clock(),
      fixed: false,
      st: 3,
    };
    if (mode !== 1) finish(r, mode === 2);
    runs.unshift(r);
    write("Nhận sự kiện " + p.ref + " · V" + f.ver);
    days = [0, 6];
    range = "7";
    go("history", "", "", String(f.id));
    detailRun(r.id);
  }
  function finish(r, missing = false, prior = []) {
    const start = performance.now();
    r.result = execute(r.def, r.payload, missing, prior);
    r.st = r.result.st;
    r.duration = Math.max(1, Math.ceil(performance.now() - start));
  }
  function detailRun(id) {
    const r = runs.find((x) => x.id === id);
    if (!r) return;
    if (r.legacy) return legacyPanel(r);
    const d = r.def,
      result = r.result,
      failed = r.st === 1 && !r.fixed;
    const prefix = `<div class="split">${status(r.st)}${tag("V" + r.v, "blue")}</div><h2>${esc(r.name)}</h2><small>${esc(r.ref)} · ${day(r.d)} ${r.time} · ${apps[r.app]} · ${r.duration ? r.duration + " ms" : "Chưa chạy"}</small>`;
    const data = result
      ? `<div class="step"><b>1. ${events[r.app][d.ev]}</b><small>Mã ${esc(r.ref)} · ${esc(r.payload.source)} · Đã giao ${r.payload.delivered}/${r.payload.qty}</small></div><div class="step"><b>2. ${esc(conditionsText(d))}</b><small>${result.pass ? "Nhánh Đúng" : "Nhánh Sai"}${r.st === 2 ? " · Dừng đúng quy tắc" : ""}</small></div>${result.out
          .map((s) => {
            const x = d.steps[s.index];
            return `<div class="step ${s.ok ? "" : s.attempts ? "bad" : "wait"}"><b>${s.index + 3}. ${acts[x.a]} · ${esc(x.person || to[x.g])}</b><small>${esc(s.note)} · ${s.attempts} lần</small><details><summary>Đầu ra</summary>${s.ok ? esc(s.body.replace(/[^\s@]+@[^\s@]+|\d{8,}/g, "•••")) : "Chưa có"}</details></div>`;
          })
          .join("")}`
      : "";
    const retry =
      failed && manager
        ? `<div class="notice orange">Chỉ thử lại phần chưa xong trên V${r.v}. Bước đã đạt giữ kết quả cũ.</div>${field("Người nhận mẫu", sel("handler", [["", "Chọn người nhận…"], "Điều phối mẫu", "Quản lý mẫu"], "", "Chọn người nhận"))}${B("Thử lại bước lỗi", "retry:" + id, "RotateCcw", "primary")}`
        : r.fixed
          ? '<div class="notice green">Đã khắc phục bằng lượt #' +
            (r.follow + 1001) +
            ".</div>"
          : r.parent != null
            ? "<p>Khôi phục từ #" +
              (r.parent + 1001) +
              " · " +
              esc(r.handler) +
              "</p>"
            : "";
    const queue =
      manager && r.st === 3
        ? B("Xử lý lượt đang chờ", "finish:" + id, "Play", "primary") +
          B("Dừng lượt", "stop:" + id, "Pause", "danger")
        : "";
    dialog(
      "Lượt #" + (r.id + 1001),
      prefix +
        data +
        retry +
        queue +
        B("Xem cấu hình được sử dụng", "showrun:" + id, "GitBranch", "link"),
      true,
    );
  }
  function retry(id, index) {
    const source = runs.find((r) => r.id === id);
    if (!source || source.st !== 1 || source.fixed) return;
    const handler = index === 1 ? "Điều phối mẫu" : "Quản lý mẫu";
    const copy = {
      ...clone(source),
      id: runId(),
      parent: source.id,
      handler,
      d: 0,
      on: today,
      time: clock(),
      payload: {
        ...source.payload,
        owner: handler,
        approver: source.payload.approver || "Quản lý mẫu",
      },
    };
    finish(copy, false, source.result.out);
    source.fixed = copy.st === 0;
    source.follow = copy.id;
    runs.unshift(copy);
    write("Thử lại " + source.ref);
    render();
    detailRun(copy.id);
  }

  const describe = (d) =>
    `<div class="stack"><div class="row">${smApp(d.app)}<div>${tag("Khi", "orange")} <b>${apps[d.app]}</b><p>${events[d.app][d.ev]}</p></div></div><div class="row">${ic("GitBranch", "purple")}<div><small>Điều kiện</small><p>${esc(conditionsText(d))}</p></div></div>${d.steps.map((x) => `<div class="row">${ic(iconsA[x.a], "green")}<div>${tag(x.otherwise ? "Sai" : "Đúng", "blue")} <b>${acts[x.a]}</b><p>${esc(x.person || to[x.g])}</p></div></div>`).join("")}</div>`;
  function flow(id) {
    let f = by(id),
      d = def(f);
    dialog(
      d.name || "Chưa đặt tên",
      `<div class="split">${badge(f)}<small>${esc(d.folder)} · ${f.live ? "V" + f.ver : "Bản nháp"}</small></div>${describe(d)}${f.live && f.draft ? '<div class="notice blue">Có nháp mới. Bản đang dùng vẫn là V' + f.ver + ".</div>" : ""}${manager ? `<div class="tools">${f.on ? B("Tạo sự kiện mẫu", "emit:" + id, "Play") : ""}${B(f.draft ? "Mở nháp" : "Chỉnh sửa", "edit:" + id, "Pencil", "primary")}${B("Nhân bản", "copy:" + id, "Copy")}${f.live ? B(f.on ? "Tạm dừng" : "Bật lại", "toggle:" + id, f.on ? "Pause" : "Play") : ""}</div>` : ""}<div class="sep split"><h3>Phiên bản</h3>${B("Lịch sử chạy", "allRuns:" + id, "History", "link")}</div>${f.live ? "<p>V" + f.ver + " · " + (f.on ? "Đang sử dụng" : "Tạm dừng") + "</p>" : ""}${f.old.map((x) => `<div class="split version"><span>V${x.v} · ${x.def.steps.length} hành động</span>${B("Xem", "prevVersion:" + id + ":" + x.v, "", "link")}${manager ? B("Khôi phục thành nháp", "restore:" + id + ":" + x.v, "RotateCcw", "link") : ""}</div>`).join("")}${f.logs.map((x) => "<small>" + esc(x) + "</small>").join("")}${manager && f.draft && !f.live ? B("Xóa bản nháp", "drop:" + id, "Trash2", "danger") : ""}`,
      true,
    );
  }
  function library() {
    let data = examples
      .map((_, i) => [i, fromTemplate(i)])
      .filter(
        ([, d]) =>
          (source === "" || d.app === +source) &&
          fold(d.name + " " + events[d.app][d.ev] + " " + apps[d.app]).includes(
            fold(q),
          ),
      );
    return (
      title("Thư viện mẫu", add()) +
      `<div class="stack">${librarySources()}<div class="box pad tools">${find("q", "Tìm theo nhu cầu hoặc ứng dụng…", q)}${sel("source", [["", "Tất cả ứng dụng"], ...apps.map((x, i) => [i, x])], source, "Ứng dụng")}${B("Bỏ lọc", "go:library", "", "link")}</div><details class="box"><summary class="pad" style="cursor:pointer"><b>Đặt hàng · ${templates.length} mẫu theo bước bàn giao</b></summary><div class="tiles pad">${
        templates
          .map((t, i) => [t, i])
          .filter(
            ([t]) =>
              (source === "" || source === "0") &&
              fold(t.name + " " + t.folder).includes(fold(q)),
          )
          .map(
            ([t, i]) =>
              '<a class="box tile" href="' +
              orderUrl("sample-" + i) +
              '"><b>' +
              esc(t.name) +
              "</b><small>" +
              stages[t.event] +
              " → " +
              esc(t.actions[0]) +
              "</small></a>",
          )
          .join("") || empt()
      }</div></details><div class="split"><h2>${data.length} mẫu đa ứng dụng</h2><small>Xem trước rồi tạo nháp</small></div><div class="tiles">${data.map(([i, d]) => B(`${pair(d)}<h3>${d.name}</h3><p>${events[d.app][d.ev]} → ${d.steps.map((x) => acts[x.a]).join(" → ")}</p><div class="split"><small>${esc(d.folder)} · ${usage[i] || 0} lượt</small><span style="color:var(--blue)">Xem mẫu ${I("ArrowUpRight", 15)}</span></div>`, "sample:" + i, "", "tile box")).join("") || empt()}</div></div>`
    );
  }
  function openEditor(d, id = null, isNew = false) {
    if (view === "edit" && editor?.dirty) saveDraft();
    selectedData = null;
    editor = { d: clone(d), id, dirty: false };
    selected = -1;
    zoom = 100;
    scenario = 0;
    stepTab = 0;
    tested = "";
    if (isNew) {
      editor.dirty = true;
      saveDraft();
    }
    go("edit");
  }
  function saveDraft() {
    if (!editor || !editor.dirty) return;
    let { id, d } = editor;
    if (id === null) {
      editor.id = Math.max(...flows.map((f) => f.id), 0) + 1;
      flows.unshift({
        id: editor.id,
        draft: clone(d),
        live: null,
        on: false,
        old: [],
        ver: 0,
        logs: [],
        owner: actor,
        created: stamp(),
      });
    } else by(id).draft = clone(d);
    by(editor.id).changed = stamp();
    write();
    editor.dirty = false;
  }
  function dirty() {
    editor.dirty = true;
    tested = "";
    saveDraft();
    if ($("draftState")) $("draftState").textContent = "Đã lưu nháp trên máy";
    if ($("publish")) $("publish").disabled = true;
    if (view === "edit" && stepTab === 2 && $("config")) {
      $("config").innerHTML = config();
    }
  }
  const cases = ["Đủ điều kiện", "Không đạt điều kiện", "Thiếu người nhận"],
    viewSteps = ["Thiết lập", "Cấu hình", "Kiểm tra"];
  function valid() {
    return !validate(editor.d);
  }
  function builder() {
    let d = editor.d,
      f = by(editor.id);
    return `<div class="pack buildbar">${sq("ArrowLeft", "go:flows", "Về danh sách")}<div class="grow"><input id="flowName" aria-label="Tên luồng" maxlength="90" value="${esc(d.name)}" placeholder="Đặt tên luồng…"></div><div class="tools">${sel("folderName", folders, d.folder, "Thư mục")}${B("Chạy thử", "test", "Play")}${B("Áp dụng mẫu", "publish", "Send", "primary", 'id="publish" ' + (tested === "ok" ? "" : 'disabled title="Cần chạy thử thành công sau lần sửa cuối"'))}</div></div><div class="pack" style="margin-bottom:13px">${tag("Bản nháp", "orange")}<small id="draftState">${f?.draft ? "Đã lưu nháp trên máy" : "Tự lưu khi thay đổi"}</small>${f?.live ? tag("V" + f.ver + (f.on ? " vẫn đang chạy" : " đang dừng"), "green") : ""}<div class="grow"></div>${B("Cách thiết kế", "help", "CircleHelp", "link")}</div><div class="box board"><div class="canvas"><div class="split"><span class="cap">${d.steps.length + 2} bước</span><div class="boardtools">${sq("Minus", "zoom:-10", "Thu nhỏ")}<small>${zoom}%</small>${sq("Plus", "zoom:10", "Phóng to")}${sq("Maximize2", "zoom:0", "Đặt lại")}</div></div><div id="tree" class="tree" style="zoom:${zoom / 100}">${tree()}</div><center class="faint">Kéo để đổi thứ tự hành động hoặc dùng ↑ ↓ trong cấu hình.</center></div><div class="config" id="config">${config()}</div></div>`;
  }
  function tree() {
    let d = editor.d;
    const node = (i, k, t, h, ico, c) =>
        B(
          `${ic(ico, c)}<span class="grow">${tag(k, c)}<b>${esc(t)}</b><small>${esc(h)}</small></span>${I(i >= 0 ? "GripVertical" : "ChevronRight", 16)}`,
          "node:" + i,
          "",
          "node " + (selected === i ? "chosen" : ""),
          i < 0 ? "" : `draggable="true" data-index="${i}"`,
        ),
      conn = `<div class="conn">${I("ArrowDown", 16)}</div>`;
    return (
      node(
        -1,
        "01   Khi",
        events[d.app][d.ev],
        apps[d.app],
        glyphs[d.app],
        "orange",
      ) +
      conn +
      node(
        -2,
        "02   Nếu",
        conditionsText(d),
        d.cond || d.checks?.length
          ? "Đúng → Tiếp tục"
          : "Mọi phiếu đều tiếp tục",
        "GitBranch",
        "purple",
      ) +
      ((d.cond || d.checks?.length) && !d.steps.some((x) => x.otherwise)
        ? '<div class="alt">Sai → Dừng và ghi lý do</div>'
        : "") +
      d.steps
        .map(
          (x, i) =>
            conn +
            node(
              i,
              String(3 + i).padStart(2, "0") +
                (x.otherwise ? "   Nếu sai" : "   Thì"),
              acts[x.a],
              x.person || to[x.g],
              iconsA[x.a],
              "blue",
            ),
        )
        .join("") +
      conn +
      B(
        "Thêm hành động",
        "append",
        "Plus",
        "",
        "" +
          (d.steps.length >= 12
            ? 'disabled title="Bản thử tối đa 12 hành động"'
            : ""),
      )
    );
  }
  function config() {
    let d = editor.d,
      x = d.steps[selected],
      i = selected,
      t = stepTab,
      head = `<div class="stack"><div class="split"><h2>${i === -1 ? "Sự kiện bắt đầu" : i === -2 ? "Điều kiện" : "Hành động " + (i + 1)}</h2>${tag("Bước " + (i === -1 ? 1 : i === -2 ? 2 : i + 3), "blue")}</div>${tab(viewSteps, t, "st")}`;
    let body = "";
    if (t === 2) {
      body = `<div class="notice blue">Dùng phiếu ${esc(currentEvent().ref)}. Không gửi dữ liệu ra ngoài.</div>${field(
        "Tình huống",
        sel(
          "scenario",
          cases.map((x, j) => [j, x]),
          scenario,
          "Tình huống",
        ),
      )}${B("Sửa dữ liệu thử", "payload", "Pencil")}${B("Chạy thử toàn luồng", "test", "Play", "primary")}${!valid() ? '<p class="notice orange">' + esc(validate(d)) + "</p>" : ""}`;
      if (tested)
        body += `<div class="notice ${tested === "ok" ? "green" : tested === "stop" ? "orange" : "red"}">${tested === "ok" ? "Đã chạy thử thành công. Có thể áp dụng trong bản mẫu." : tested === "stop" ? "Dừng đúng điều kiện. Hãy kiểm tra cả nhánh đạt trước khi áp dụng." : tested === "missing" ? "Chưa có người nhận trong phiếu thử. Chọn tình huống đủ dữ liệu và thử lại." : esc(activeError)}</div>${sim.map((x) => '<div class="step"><b>' + esc(x[0]) + "</b><small>" + esc(x[1]) + "</small></div>").join("")}`;
    } else if (t === 0) {
      body =
        i === -1
          ? field(
              "Ứng dụng nguồn *",
              sel(
                "evApp",
                apps.map((x, j) => [j, x]),
                d.app,
                "Ứng dụng",
              ),
            ) +
            field(
              "Sự kiện *",
              sel(
                "event",
                events[d.app].map((x, j) => [j, x]),
                d.ev,
                "Sự kiện",
              ),
            )
          : i === -2
            ? field(
                "Quy tắc",
                sel(
                  "cond",
                  conds.map((x, j) => [j, x]),
                  d.cond,
                  "Điều kiện",
                ),
              ) +
              B("Thêm điều kiện VÀ / HOẶC", "checkForm", "SlidersHorizontal") +
              "<small>" +
              esc(conditionsText(d)) +
              "</small>" +
              `<div class="notice blue">${d.cond ? "Nếu đúng, chạy các hành động bên dưới. Nhánh Sai mặc định dừng nếu chưa có hành động." : "Không loại phiếu nào theo điều kiện."}</div>`
            : field(
                "Hành động *",
                sel(
                  "action",
                  acts.map((a, j) => [j, a]),
                  x.a,
                  "Hành động",
                ),
              ) +
              field(
                x.a === 5 ? "Đích mô phỏng" : "Chuyển đến *",
                sel(
                  "group",
                  to
                    .map((a, j) => [j, a])
                    .filter(([j]) => (x.a === 5 ? j === 7 : j !== 7)),
                  x.g,
                  "Nơi nhận",
                ),
              ) +
              field(
                "Chạy ở nhánh",
                sel(
                  "branch",
                  [
                    [0, "Đúng"],
                    [1, "Sai"],
                  ],
                  Number(!!x.otherwise),
                  "Nhánh",
                ),
              ) +
              (x.a !== 5 && x.a !== 4
                ? field(
                    "Hoặc một người cụ thể",
                    sel(
                      "personTo",
                      [
                        ["", "Theo nhóm trên"],
                        ...staff().map((s) => [
                          s.name,
                          s.name + " · " + s.id.toLowerCase() + "@example.test",
                        ]),
                      ],
                      x.person || "",
                      "Người nhận",
                    ),
                  )
                : "") +
              `<div class="tools">${B("Lên", "shift:-1", "ArrowUp", "", i === 0 ? "disabled" : "")}${B("Xuống", "shift:1", "ArrowDown", "", i === d.steps.length - 1 ? "disabled" : "")}${B("Xóa", "del", "Trash2", "danger")}</div>`;
      body += `<p class="muted">${i === -1 ? "Chọn thẻ trên sơ đồ để chỉnh từng bước. Mỗi lần sửa sẽ cần chạy thử lại." : i === -2 ? "Các lựa chọn ở đây là điều kiện mẫu." : "Mở Cấu hình để chỉnh nội dung và biến."}</p>`;
    } else {
      body =
        i >= 0
          ? field(
              "Nội dung *",
              `<textarea id="message" maxlength="450" rows="5">${esc(x.body)}</textarea>`,
            ) +
            `<div class="tools">${fields.map((z, j) => B("+ " + z, "insert:" + j, "", "pill")).join("")}</div><small>Trường lấy từ sự kiện đầu tiên.</small><div class="notice blue" id="previewText">${esc(fill(x.body))}</div>`
          : i === -1
            ? `<div class="notice blue">${apps[d.app]} · ${events[d.app][d.ev]}</div><h3>Dữ liệu thử</h3>${line("Mã phiếu", "WF-018")}${line("Người phụ trách", "Điều phối mẫu")}${B("Chọn điều kiện", "node:-2", "GitBranch")}`
            : `<b>${esc(conditionsText(d))}</b><div class="notice green">Đúng → ${esc(d.steps.length ? acts[d.steps[0].a] : "Thêm hành động")}</div>${B("Chỉnh điều kiện", "checkForm", "SlidersHorizontal")}`;
    }
    return (
      head +
      body +
      `<div class="actions sep">${t ? B("Quay lại", "st:" + (t - 1), "ChevronLeft") : ""}${t < 2 ? B("Tiếp tục", "st:" + (t + 1), "ArrowRight", "primary") : tested === "ok" ? B("Áp dụng mẫu", "publish", "Check", "primary") : ""}</div></div>`
    );
  }
  const fill = (s) => expand(s, currentEvent());
  function focusConfig() {
    if (innerWidth < 981) $("config").scrollIntoView({ block: "start" });
    else if (stepTab === 2) $("config").scrollIntoView({ block: "nearest" });
  }
  function move(a, b) {
    let s = view === "edit" ? editor.d.steps : diagram;
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      b < 0 ||
      a < 0 ||
      b >= s.length ||
      a >= s.length ||
      b === a
    )
      return;
    s.splice(b, 0, s.splice(a, 1)[0]);
    if (view === "edit") {
      selected = b;
      dirty();
      stepTab = 0;
    } else {
      if (hasLoop(rooms.map((x) => x.path))) {
        s.splice(a, 0, s.splice(b, 1)[0]);
        toast("Không thể tạo vòng lặp");
        return;
      }
      rooms[boardId].date = stamp();
      write("Sắp xếp sơ đồ");
    }
    main();
  }
  function mapview() {
    return (
      title(
        "Sơ đồ luồng",
        (manager
          ? B("Tạo sơ đồ", "newMap", "Plus", "primary") +
            B("Chọn luồng", "pickMap", "Pencil")
          : "") +
          sel(
            "diagram",
            rooms.map((r, j) => [j, r.name]),
            boardId,
            "Sơ đồ hiện tại",
          ),
      ) +
      `<div class="studio-map-info">${I("Network",18)}<strong>${diagram.length} luồng</strong><span>${diagram.filter(id=>by(id)?.on).length} đang bật</span><span>${new Set(diagram.map(id=>def(by(id)).app)).size} ứng dụng</span></div><div class="board box"><div class="canvas"><strong>${esc(diagramName)}</strong><div class="tree">${diagram
        .map((id, j) => {
          let d = def(by(id));
          return (
            (j ? '<div class="conn">' + I("ArrowDown") + "</div>" : "") +
            `<div class="node box" draggable="${manager}" data-index="${j}">${smApp(d.app)}<div class="grow">${B(esc(d.name), "flow:" + id, "", "link title")}<small>${esc(d.folder)} · V${by(id).ver}</small></div>${badge(by(id))}${manager?I("GripVertical"):""}</div>`
          );
        })
        .join(
          "",
        )}</div></div><div class="config stack" style="align-content:start"><h2>Thứ tự liên kết</h2><p class="muted">Bấm tên để xem. ${manager?"Kéo thẻ hoặc dùng mũi tên để sắp xếp.":"Chỉ Quản lý được đổi thứ tự."}</p>${!manager?"":diagram.map((x, i) => `<div class="split"><b class="grow">${i + 1}. ${esc(def(by(x)).name)}</b>${B("", "mapmove:" + i + ":-1", "ArrowUp", "sq", 'aria-label="Đưa lên" ' + (i ? "" : "disabled"))}${B("", "mapmove:" + i + ":1", "ArrowDown", "sq", 'aria-label="Đưa xuống" ' + (i === diagram.length - 1 ? "disabled" : ""))}</div>`).join("")}<div class="notice orange">Sơ đồ chỉ minh họa quan hệ. Đổi vị trí không tự bật liên kết thực thi.</div></div></div>`
    );
  }
  function diagramForm() {
    dialog(
      "Chọn luồng trong sơ đồ",
      field(
        "Tên sơ đồ",
        `<input id="diag" value="${draftIndex === -1 ? "" : esc(diagramName)}" maxlength="70">`,
      ) +
        flows
          .filter((f) => f.live)
          .map(
            (f) =>
              `<label class="row"><input name="df" type="checkbox" value="${f.id}" ${draftIndex !== -1 && diagram.includes(f.id) ? "checked" : ""}>${esc(f.live.name)}</label>`,
          )
          .join("") +
        modalEnd("mapSave", "Lưu sơ đồ"),
    );
  }

  function connect() {
    const labels = ["Tất cả", "Trong hệ thống", "Ngoài hệ thống"],
      matches = (x, i) =>
        !i || (i === 1 ? x.state === "Nội bộ" : x.state !== "Nội bộ");
    const a = integrations.filter(
        (x) =>
          fold(x.n + " " + x.code).includes(fold(q)) &&
          (!filter || x.state === filter) &&
          matches(x, appScope),
      ),
      foot = pager(a.length);
    return (
      title(
        "Kết nối",
        manager ? B("Thêm ứng dụng", "integration", "Plus", "primary") : "",
        "Quản trị",
      ) +
      `<div class="stack"><div class="notice blue">Chỉ đăng ký và kiểm tra dữ liệu mẫu. Quyền dùng ứng dụng và trạng thái kết nối được quản lý riêng.</div>
 <div class="tools">${tab(
   labels.map(
     (x, i) => x + " · " + integrations.filter((v) => matches(v, i)).length,
   ),
   appScope,
   "appScope",
 )}${B("Đã duyệt · " + integrations.filter((x) => x.state === "Đã duyệt").length, "appState:1")}${B("Chờ duyệt · " + integrations.filter((x) => x.state === "Chờ duyệt").length, "appState:2")}</div>
 <div class="box"><div class="tools tablehead">${find("q", "Tìm sản phẩm, mã…", q)}${sel("filter", [["", "Tất cả trạng thái"], "Nội bộ", "Bản thử", "Chờ duyệt", "Đã duyệt", "Trả lại"], filter, "Trạng thái")}</div>${tbl(
   ["Sản phẩm", "Mã", "Ngày tạo", "Trạng thái", "Lịch sử", ""],
   a
     .slice(pg * size, pg * size + size)
     .map(
       (x) =>
         `<tr><td><div class="row">${x.icon && /^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(x.icon) ? '<img class="darkLogo" src="' + x.icon + '" alt="">' : ic("Cable")}<b>${esc(x.n)}</b></div></td><td class="mono">${esc(x.code)}</td><td>${esc(x.created.split("-").reverse().join("/"))}</td><td>${tag(x.state, x.state === "Chờ duyệt" ? "orange" : "blue")}</td><td>${sourceRecord(x)<0 ? "—" : B("Xem lượt","appRuns:"+sourceRecord(x),"History","link")}</td><td>${B("Chi tiết", "int:" + integrations.indexOf(x), "ChevronRight", "link")}</td></tr>`,
     )
     .join(""),
 )}${foot}</div></div>`
    );
  }
  function intForm() {
    appIcon = "";
    dialog(
      "Đăng ký ứng dụng thử",
      field("Tên ứng dụng *", input("intname", "Tên minh họa")) +
        field("Mã ứng dụng *", input("intcode", "VD_MAU", 28)) +
        field("Chức năng", input("intdesc", "Mô tả ngắn", 130)) +
        field(
          "Cách xác thực",
          sel(
            "auth",
            ["Webhook", "OAuth2", "API key"],
            "Webhook",
            "Cách xác thực",
          ),
        ) +
        field("Sự kiện *", input("intEvent", "Ví dụ: Thêm phiếu")) +
        field("Hành động *", input("intAction", "Ví dụ: Nhận dữ liệu")) +
        field(
          "Logo * · chọn hoặc kéo thả PNG/SVG tối đa 5 MB",
          '<div class="filedrop"><input id="intLogo" type="file" accept=".png,.svg"><span id="logoInfo"></span></div>',
        ) +
        "<small>Không nhập khóa, địa chỉ dịch vụ hay thông tin khách hàng. Ảnh dùng bản PNG thu nhỏ.</small>" +
        modalEnd("saveInt", "Gửi duyệt mẫu"),
      true,
    );
  }
  async function loadIcon(file) {
    appIcon = "";
    $("logoInfo").textContent = "";
    if (
      !file ||
      file.size > 5242880 ||
      !["image/png", "image/svg+xml"].includes(file.type)
    )
      return warn("Chọn PNG hoặc SVG tối đa 5 MB.");
    if (file.type === "image/svg+xml") {
      const xml = await file.text();
      if (
        /<!DOCTYPE|<!ENTITY|<\?|\b(?:href|src)\s*=|url\s*\(|\bon[a-z]+\s*=|<style|<script|foreignObject/i.test(
          xml,
        )
      )
        return warn("Chỉ dùng SVG tĩnh với đường nét và hình cơ bản.");
      const el = new DOMParser().parseFromString(
        xml,
        "image/svg+xml",
      ).documentElement;
      if (
        el.localName !== "svg" ||
        [...el.querySelectorAll("*")].some(
          (e) =>
            ![
              "path",
              "rect",
              "g",
              "polygon",
              "circle",
              "ellipse",
              "line",
              "polyline",
              "title",
              "desc",
            ].includes(e.localName),
        )
      )
        return warn("SVG không hợp lệ hoặc chứa thành phần không được hỗ trợ.");
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 80;
      canvas.getContext("2d").drawImage(img, 0, 0, 80, 80);
      if ($("intLogo") && $("intLogo").files[0] === file) {
        appIcon = canvas.toDataURL("image/png");
        $("logoInfo").innerHTML =
          '<img class="darkLogo" alt="Logo xem trước" src="' + appIcon + '">';
        warn("");
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function integrationDetail(i) {
    const x = integrations[i];
    dialog(
      x.n,
      tag(x.state, "blue") +
        line("Mã ứng dụng", esc(x.code)) +
        line("Khai báo xác thực", esc(x.auth)) +
        line("Sự kiện hoặc mô tả", esc(x.desc || "Chưa khai báo")) +
        (x.event
          ? line("Sự kiện → Hành động", esc(x.event + " → " + x.action))
          : "") +
        line("Kết nối", "Chưa cấp khóa thật") +
        `<div class="notice blue">${x.state === "Chờ duyệt" ? "Người lập không thể tự duyệt. Chuyển sang vai Giám đốc qua tài khoản mẫu." : "Bản thử chỉ kiểm tra khai báo, không kết nối dịch vụ."}</div>` +
        (x.state === "Chờ duyệt" && actor !== x.owner
          ? B("Duyệt ứng dụng mẫu", "approve:" + i, "Check", "primary") +
            B("Trả lại", "decline:" + i, "RotateCcw")
          : "") +
        B("Kiểm tra khai báo", "probe:" + i, "CheckCheck") +
        '<div id="probe" role="status"></div>',
    );
  }
  const staff = () => book.staff.filter((s) => s.phase === 2);
  function settings() {
    const nav = tab(
      ["Người dùng", "Quy tắc", "Thông báo", "Nhật ký", "Bố cục"],
      configTab,
      "adminTab",
    );
    let body = "";
    if (!configTab) {
      const a = people.filter(
          (x) =>
            fold([...x, x[0] + "@example.test"].join(" ")).includes(fold(q)) &&
            (!usersOrg || usersOrg === x[3]) &&
            (!usersRole || x[2].includes(usersRole)) &&
            (!usersState || usersState === x[5]),
        ),
        foot = pager(a.length);
      body = `<div class="box"><div class="tools tablehead">${find("q", "Mã, họ tên hoặc email…", q)}${sel("org", [["", "Mọi đơn vị"], ...new Set(people.map((x) => x[3]))], usersOrg, "Đơn vị")}${sel("urole", [["", "Mọi vai trò"], ...roleList], usersRole, "Vai trò")}${sel("ustate", [["", "Trạng thái"], "Đang dùng", "Tạm dừng"], usersState, "Trạng thái")}</div>${tbl(
        ["Nhân viên", "Đơn vị / vị trí", "Vai trò", "Trạng thái", ""],
        a
          .slice(pg * size, pg * size + size)
          .map(
            (x) =>
              `<tr><td><b>${esc(x[1])}</b><small>${esc(x[0])} · ${esc(x[0].toLowerCase())}@example.test</small></td><td>${esc(x[3])}<small>${esc(x[4])}</small></td><td>${esc(x[2])}</td><td>${tag(x[5], x[5] === "Đang dùng" ? "green" : "orange")}</td><td>${manager ? sq("Pencil", "editUser:" + people.indexOf(x), "Sửa vai trò") + sq("UserMinus", "remove:" + people.indexOf(x), "Gỡ quyền", "danger") : ""}</td></tr>`,
          )
          .join(""),
      )}${foot}</div>`;
    } else if (configTab === 1) {
      const p = profile.rules || {};
      body = `<div class="box pad stack"><h2>Duyệt hủy đơn</h2><p class="muted">Chọn người tiếp nhận đề nghị. Không tự hủy, hoàn tiền, sửa tồn kho hay ghi doanh số.</p>
 <div class="flexgrid">${["Đơn chưa thanh toán", "Đã đặt nhà máy", "Đã thu tiền", "Lead từ kênh ngoài"].map((t, i) => field(t, sel("policy" + i, ["Chưa cấu hình", "Trưởng bộ phận", "Giám đốc", "Kế toán → Giám đốc"], p[i], t))).join("")}</div>
 ${manager ? B("Lưu quy tắc mẫu", "policy", "Check", "primary") : ""}<div class="notice orange">Thiếu quy tắc → giữ yêu cầu chờ. Không cho người lập tự duyệt.</div><h2>Kiểm tra ghi nhận KPI</h2>${goalTest()}<a href="${link("goals")}">Mở mục tiêu và KPI trong Workflow ↗</a></div>`;
    } else if (configTab === 2) {
      body = `<div class="box pad stack"><h2>Thông báo của tôi</h2><label class="row"><input id="notify" type="checkbox" ${preference.notify ? "checked" : ""}> Báo khi có bước lỗi</label>${apps.map((n, i) => `<label class="row"><input type="checkbox" name="notifyApp" value="${i}" ${preference.apps.includes(i) ? "checked" : ""}>${n}</label>`).join("")}${B("Lưu tùy chọn", "savePrefs", "Check", "primary")}</div>`;
    } else if (configTab===4) body=layoutSettings();
    else
      body = `<div class="box pad stack">${
        audit
          .slice(0, 100)
          .map((item) =>
            line(
              esc(item.stamp) +
                " · " +
                (item.actor === "manager" ? "Quản lý" : "Giám đốc"),
              esc(item.note),
            ),
          )
          .join("") || empt("Chưa có thao tác trong bản thử.")
      }</div>`;
    return (
      title(
        "Thiết lập Workflow",
        manager && !configTab
          ? B("Thêm người dùng", "addUser", "UserPlus", "primary")
          : "",
        "Quản trị",
      ) +
      `<div class="stack"><div class="notice blue">Quyền thử trong Workflow. Danh tính và kết nối chung do <a href="${homeUrl.endsWith(".html") ? "settings.html" : "/settings"}">Thiết lập hệ thống</a> quản lý.</div>${nav}${body}</div>`
    );
  }
  function pickUser() {
    const pool = staff().filter((p) => !people.some((x) => x[0] === p.id));
    dialog(
      "Chọn nhân viên",
      find("findStaff", "Mã, họ tên hoặc email") +
        sel(
          "orgFilter",
          [["", "Mọi đơn vị"], ...new Set(pool.map((x) => x.org))],
          "",
          "Đơn vị",
        ) +
        `<div class="stack" id="pool">${pool.map((p) => `<label class="person" data-org="${esc(p.org)}"><input type="checkbox" name="member" value="${esc(p.id)}" ${picked.includes(p.id) ? "checked" : ""}><span><b>${esc(p.name)}</b><small> · ${esc(p.org)} · ${esc(p.title)}<br>${esc(p.id)} · ${esc(p.id.toLowerCase())}@example.test</small></span></label>`).join("") || empt("Mọi người đã được cấp quyền mẫu.")}</div>` +
        B(
          "Tiếp tục",
          "nextUser",
          "ArrowRight",
          "primary",
          'id="continueUser" ' + (picked.length ? "" : "disabled"),
        ),
      true,
    );
  }
  function peopleForm(id) {
    const member = people[id];
    dialog(
      "Gán vai trò",
      `<h3>${member ? esc(member[1]) : picked.length + " nhân viên đã chọn"}</h3>${roleList.map((n, j) => `<label class="row"><input type="checkbox" name="roles" value="${j}" ${(member ? member[2].includes(n) : j === 2) ? "checked" : ""}>${n}</label>`).join("")}${field("Trạng thái", sel("userStatus", ["Đang dùng", "Tạm dừng"], member?.[5] || "Đang dùng", "Trạng thái"))}<small>Danh sách này chỉ mô phỏng phân quyền. Không tạo tài khoản thật.</small>${member ? "" : B("Chọn lại", "backUser", "ArrowLeft")}${modalEnd("saveUser:" + id, "Lưu quyền mẫu")}`,
    );
  }
  const messages = () =>
    preference.notify
      ? pending().filter((r) => preference.apps.includes(r.app))
      : [];
  const unread = () =>
    messages().filter((r) => !preference.read.includes(r.ref + "-" + r.id));
  function alerts() {
    const a = unreadOnly ? unread() : messages();
    dialog(
      "Thông báo",
      `<div class="tools">${B(unreadOnly ? "Xem tất cả" : "Chưa đọc", "unread")}${B("Đánh dấu đã đọc", "readAll", "CheckCheck")}${sq("Settings", "preferences", "Thiết lập thông báo")}</div>${a.map((r) => B(esc(r.ref + " · " + r.name), "msg:" + r.id, "CircleAlert", "sidebtn " + (unread().includes(r) ? "red" : ""))).join("") || empt("Không có thông báo phù hợp.")}`,
      true,
    );
  }

  function goalTest() {
    return `<div class="stack"><div class="hero">${ic("Target", "")}<div><h2>Thử tính điểm khi làm lại</h2><p>Ví dụ một việc gốc đã được nghiệm thu. Điểm minh họa không chuyển sang lương.</p></div></div><div class="box pad stack"><div class="two">${field("Số lần sửa lại", sel("fixes", [0, 1, 2, 3], 1, "Số lần sửa"))}${field("Phát sinh có mã riêng", sel("extra", ["Chưa có", "Chờ duyệt", "Đã duyệt"], 0, "Phát sinh"))}</div><div class="notice green" id="points">Việc gốc 5 điểm + phát sinh 0 điểm = 5 điểm</div><small>Mở lại việc không tạo lần ghi điểm mới. Sau khi khóa kỳ, điều chỉnh phải có chứng từ và kỳ ghi nhận riêng.</small></div></div>`;
  }
  function modalEnd(cmd, name) {
    return `<div class="actions">${B("Hủy", "close")}${B(name, cmd, "Check", "primary")}</div>`;
  }
  function quick() {
    let key = fold($("searchQ").value);
    $("hits").innerHTML =
      [
        ...nav
          .filter((x) => fold(x[1]).includes(key))
          .map((x) => B(x[1], "go:" + x[0], x[2], "sidebtn")),
        ...flows
          .filter((f) => fold(def(f).name).includes(key))
          .map((f) =>
            B(
              esc(def(f).name || "Chưa đặt tên"),
              "flow:" + f.id,
              "Zap",
              "sidebtn",
            ),
          ),
        ...runs
          .filter((r) => key && fold(r.ref).includes(key))
          .slice(0, 5)
          .map((r) =>
            B(
              esc(r.ref) + " · " + esc(r.name),
              "run:" + r.id,
              "FileText",
              "sidebtn",
            ),
          ),
      ].join("") || empt();
  }
  function warn(t) {
    $("warn").textContent = t;
  }
  const input = (id, txt, len = 50) =>
    `<input id="${id}" maxlength="${len}" placeholder="${txt}">`;
  function command(cmd) {
    let [k, a, b] = cmd.split(":"),
      i = +a,
      f = by(a),
      d = editor?.d;
    if (
      !manager &&
      !"go menu close mini help search refresh sort filter filterOK cols colsOK resetCols column backOverview scopeReset quickState homeFlows sourceFlows sourceSamples appRuns only allRuns summary pg custom run showrun folder flow sample prevVersion appScope appState int approve decline decide probe adminTab preferences savePrefs alerts unread msg readAll export"
        .split(" ")
        .includes(k)
    )
      return dialog(
        "Chỉ xem",
        "Vai Giám đốc xem dữ liệu và duyệt đề nghị tích hợp. Chuyển sang Quản lý để thiết kế.",
      );
    switch (k) {
      case "backOverview":
        go("home","",source);
        break;
      case "scopeReset":
        range = "7";
        days = [0,6];
        go("home");
        break;
      case "quickState":
        if (view==="library") source=a;
        else filter=a;
        pg=0;
        main();
        break;
      case "homeFlows":
        go("flows",a,source);
        break;
      case "sourceFlows":
        go("flows","",a);
        break;
      case "sourceSamples":
        go("library","",a);
        break;
      case "go":
        go(a,b||"",view==="home" && a==="history" ? source : "");
        break;
      case "close":
        pop.close();
        break;
      case "menu":
        dialog(
          "Điều hướng Workflow",
          '<div class="navlist stack">' +
            navigation() +
            B("Hướng dẫn", "help", "CircleHelp", "link") +
            "</div>",
        );
        break;
      case "mini":
        mini = !mini;
        preference.dim = mini;
        write();
        render();
        break;
      case "help":
        dialog(
          "Thử trong 3 phút",
          `<b>1. Xử lý một lỗi</b><p>Tổng quan → Xem lỗi cần xử lý → DH-052 → đối chiếu và thử lại.</p><b>2. Thiết kế một luồng</b><p>Thư viện mẫu → mở mẫu → chọn thẻ → Cấu hình → Chạy thử → Áp dụng mẫu. Kéo các hành động hoặc dùng nút Lên, Xuống.</p><b>3. Kiểm tra điểm</b><p>Mở Thiết lập → Quy tắc, tăng số lần sửa rồi duyệt việc phát sinh để so sánh.</p>${B("Xem mẫu có sẵn", "go:library", "LayoutGrid", "primary")}<small>Ctrl K để tìm kiếm, Esc để đóng. Dữ liệu mẫu được lưu trong trình duyệt.</small>`,
        );
        break;
      case "search":
        dialog(
          "Tìm nhanh",
          '<slot name="search"></slot>' +
            '<div id="hits" class="stack" style="gap:3px"></div>',
        );
        quick();
        $("searchQ").value="";
        quick();
        $("searchQ").focus();
        break;
      case "appRuns":
        go("history", "", a);
        break;
      case "only":
        summary = 0;
        flowFilter = a;
        pg = 0;
        main();
        break;
      case "allRuns":
        days = [0, 59];
        range = "custom";
        go("history", "", "", a);
        break;
      case "summary":
        summary = i;
        pg = 0;
        main();
        break;
      case "pg":
        pg = i;
        main();
        window.scrollTo(0, 0);
        break;
      case "custom": {
        let start = $("start").value,
          end = $("end").value;
        if (!start || !end || start > end || end > date(0) || start < date(59))
          return warn("Chọn khoảng hợp lệ trong 60 ngày dữ liệu mẫu.");
        days = [
          (base - Date.parse(end)) / 86400000,
          (base - Date.parse(start)) / 86400000,
        ];
        range = "custom";
        pg = 0;
        pop.close();
        render();
        break;
      }
      case "run":
        detailRun(i);
        break;
      case "showrun": {
        let r = runs.find((x) => x.id === i);
        dialog(
          "Cấu hình V" + r.v,
          describe(r.def) + B("Về lượt chạy", "run:" + i, "ArrowLeft"),
        );
        break;
      }
      case "retry":
        if (!$("handler").value) return warn("Chọn người nhận để thử lại.");
        confirmIt(
          "Thử lại bước lỗi?",
          `<div class="notice blue">Chuyển việc cho ${esc($("handler").value)} trên dữ liệu mẫu. Lượt gốc #${i + 1001} vẫn được giữ.</div>`,
          "retryOK:" + i + ":" + $("handler").selectedIndex,
          "Thử lại",
        );
        break;
      case "folder":
        folder = ["", ...folders][i];
        pg = 0;
        main();
        break;
      case "flow":
        flow(i);
        break;
      case "new": {
        let r = fromTemplate(0);
        r.name = "";
        r.cond = 0;
        r.folder = folder || folders[0];
        r.steps = [
          { a: 0, g: 0, body: "Xử lý [Mã phiếu] · [Người phụ trách]" },
        ];
        openEditor(r);
        $("flowName").focus();
        break;
      }
      case "sample": {
        let r = fromTemplate(i);
        dialog(
          r.name,
          describe(r) +
            (manager ? B("Sử dụng mẫu", "use:" + a, "Plus", "primary") : ""),
          true,
        );
        break;
      }
      case "use":
        usage[i] = (usage[i] || 0) + 1;
        openEditor(fromTemplate(i), null, true);
        break;
      case "edit":
        openEditor(f.draft || f.live, i);
        break;
      case "copy": {
        let x = clone(def(f));
        x.name = "Bản sao · " + x.name;
        openEditor(x, null, true);
        break;
      }
      case "restore":
        confirmIt(
          "Khôi phục V" + b + " thành nháp?",
          describe(f.old.find((v) => v.v === +b).def) +
            "<small>Thay thế nháp nếu có. Bản hiệu lực vẫn giữ nguyên.</small>",
          "restoreOK:" + i + ":" + b,
          "Tạo nháp",
        );
        break;
      case "restoreOK":
        openEditor(f.old.find((v) => v.v === +b).def, i, true);
        break;
      case "toggle":
        confirmIt(
          f.on ? "Tạm dừng luồng?" : "Bật lại bản V" + f.ver + "?",
          `<p>${esc(f.live.name)}</p><p>Chỉ thay đổi việc nhận sự kiện mới trong mô hình. Các lượt đã ghi vẫn giữ nguyên.</p>`,
          "toggleOK:" + i,
        );
        break;
      case "toggleOK":
        f.on = !f.on;
        f.changed = stamp();
        f.logs.unshift(f.on ? "Đã bật lại" : "Đã tạm dừng");
        write("Đổi trạng thái " + cell(f, 0));
        pop.close();
        render();
        toast(f.on ? "Đã bật lại bản mẫu" : "Đã tạm dừng bản mẫu");
        break;
      case "drop":
        confirmIt(
          "Xóa bản nháp?",
          esc(f.draft.name),
          "dropOK:" + i,
          "Xóa nháp",
        );
        break;
      case "dropOK":
        if (!f.live && !diagram.includes(i))
          flows = flows.filter((x) => x.id !== i);
        write("Xóa nháp");
        pop.close();
        main();
        break;
      case "node":
        selected = i;
        stepTab = 0;
        main();
        focusConfig();
        break;
      case "st":
        stepTab = i;
        main();
        focusConfig();
        break;
      case "zoom":
        zoom = i ? Math.min(130, Math.max(70, zoom + i)) : 100;
        main();
        break;
      case "shift":
        move(selected, selected + i);
        break;
      case "append":
        if (d.steps.length < 12) {
          d.steps.push({ a: 1, g: 3, body: "Thông báo [Mã phiếu]" });
          selected = d.steps.length - 1;
          dirty();
          stepTab = 0;
          main();
          focusConfig();
        }
        break;
      case "del":
        confirmIt(
          "Xóa bước này?",
          esc(acts[d.steps[selected].a]) + " · " + esc(to[d.steps[selected].g]),
          "delOK",
          "Xóa bước",
        );
        break;
      case "delOK":
        pop.close();
        d.steps.splice(selected, 1);
        selected = -2;
        dirty();
        main();
        break;
      case "insert": {
        let t = $("message");
        t.setRangeText(
          "[" + fields[i] + "]",
          t.selectionStart,
          t.selectionEnd,
          "end",
        );
        t.focus();
        t.dispatchEvent(new Event("input", { bubbles: true }));
        break;
      }
      case "test":
        testDraft();
        break;
      case "mapmove":
        move(i, i + Number(b));
        break;

      case "refresh":
        restore();
        render();
        toast("Đã tải lại sổ thử");
        break;
      case "sort":
        if (sortKey === i) sortAsc = !sortAsc;
        else {
          sortKey = i;
          sortAsc = true;
        }
        pg = 0;
        main();
        break;
      case "unmark":
        chosen = [];
        main();
        break;
      case "bulkMove":
        dialog(
          "Chuyển " + chosen.length + " luồng",
          field("Đến thư mục", sel("destination", folders, folder, "Thư mục")) +
            modalEnd("moveOK", "Di chuyển"),
        );
        break;
      case "moveOK":
        chosen.forEach((id) => setFolder(id, $("destination").value));
        write("Di chuyển " + chosen.length + " luồng");
        go("flows");
        break;
      case "bulkDrop": {
        const block = chosen.filter(
          (n) => by(n).live || rooms.some((x) => x.path.includes(n)),
        );
        if (block.length)
          return dialog(
            "Giữ luồng có lịch sử",
            "Chỉ xóa các bản nháp chưa từng chạy. Đã giữ toàn bộ lựa chọn. Hãy tạm dừng những luồng được phát hành.",
          );
        confirmIt(
          "Xóa " + chosen.length + " nháp?",
          chosen.map((id) => esc(cell(by(id), 0))).join("<br>"),
          "deleteMany",
          "Xóa nháp",
        );
        break;
      }
      case "deleteMany":
        flows = flows.filter((x) => !chosen.includes(x.id) || x.live);
        write("Xóa " + chosen.length + " nháp");
        chosen = [];
        pop.close();
        main();
        break;
      case "export":
        download("Workflow", [
          preference.cols.map((j) => cols[j]),
          ...rows().map((f) => preference.cols.map((i) => String(cell(f, i)))),
        ]);
        break;
      case "import":
        marked = [];
        dialog(
          "Nhập luồng từ mẫu",
          `<div class="notice blue">Mỗi dòng được chọn tạo một bản nháp riêng. Bạn có thể bỏ qua hoặc vẫn nhập tên trùng. Tối đa 100 dòng và 2 MB, chấp nhận XLSX hoặc CSV.</div>${B("Tải tệp mẫu", "exampleFile", "Download")}${field("Chọn tệp", '<input type="file" id="batch" accept=".xlsx,.csv">')}<details><summary>Tên mẫu được hỗ trợ</summary>${examples.map((x) => "<p>" + x[0] + "</p>").join("")}</details>`,
        );
        break;
      case "exampleFile":
        download("Mau-nhap-luong", [
          ["Tên luồng", "Thư mục", "Tên mẫu"],
          ["Báo nghỉ cho phụ trách", "Nhân sự", examples[2][0]],
        ]);
        break;
      case "importOK": {
        const selected = marked.filter((r, i) =>
          !needsReview(r) || pop.querySelector('[data-duplicate="' + i + '"]')?.checked,
        );
        if (!selected.length) return;
        const skipped = marked.length - selected.length;
        let n = Math.max(...flows.map((x) => x.id), 0);
        for (const x of selected) {
          if (!folders.includes(x.folder)) folders.push(x.folder);
          flows.unshift({
            id: ++n,
            draft: { ...fromTemplate(x.idx), name: x.name, folder: x.folder },
            live: null,
            on: false,
            ver: 0,
            logs: [],
            old: [],
            created: stamp(),
            owner: actor,
          });
        }
        const result = "Đã nhập " + selected.length + " bản nháp" +
          (skipped ? " · Đã bỏ qua " + skipped + " dòng trùng" : "");
        write(result);
        toast(result);
        marked = [];
        go("flows", "draft");
        break;
      }
      case "cols":
        pickCol = [...preference.cols];
        columns();
        break;
      case "resetCols":
        pickCol = [0, 1, 2, 3];
        columns();
        break;
      case "column": {
        let j = pickCol.indexOf(i),
          t = j + Number(b);
        if (j > 0 && t > 0 && t < pickCol.length) {
          pickCol.splice(t, 0, pickCol.splice(j, 1)[0]);
          columns();
        }
        break;
      }
      case "colsOK":
        preference.cols = pickCol;
        write();
        pop.close();
        main();
        break;
      case "filter":
        advancedForm();
        break;
      case "filterOK":
        advanced = Object.fromEntries(
          [0, 2, 5, 6, 1, 8].map((j) => [j, $("adv" + j).value.trim()]),
        );
        pg = 0;
        pop.close();
        main();
        break;
      case "folderNew":
        folderIcon = 0;
        folderForm(false);
        break;
      case "folderEdit":
        folderIcon = folderIcons[folder] || 0;
        folderForm(true);
        break;
      case "glyph":
        folderIcon = i;
        pop
          .querySelectorAll(".swatch button")
          .forEach((x, j) => x.classList.toggle("activefilter", i === j));
        break;
      case "folderSave": {
        const t = sanitizeFolder($("fn").value);
        if (
          !t ||
          ["__proto__", "constructor", "prototype"].includes(t) ||
          folders.some((x) => fold(x) === fold(t) && (!i || x !== folder))
        )
          return warn("Nhập tên mới chưa dùng.");
        renameFolder(i ? folder : "", t);
        folderIcons[t] = folderIcon;
        folder = t;
        write("Lưu thư mục " + t);
        pop.close();
        main();
        break;
      }
      case "removeFolder":
        confirmIt(
          "Xóa thư mục?",
          "Các luồng được giữ trong Chưa phân loại. Không xóa bản chạy.",
          "removeFolderOK",
        );
        break;
      case "removeFolderOK":
        renameFolder(folder, "Chưa phân loại");
        write("Xóa thư mục " + folder);
        go("flows");
        break;
      case "orderRetry":
        confirmIt(
          "Thử lại giao việc?",
          esc(runs.find((r) => r.id === i).ref) +
            " · Chỉ khôi phục bước lỗi trên phiên bản gốc.",
          "orderOK:" + i,
          "Thử lại bước lỗi",
        );
        break;
      case "orderOK":
        retryOrder(i).catch(fault);
        break;
      case "retryOK":
        retry(i, +b);
        break;
      case "emit":
        emitForm(i);
        break;
      case "emitOK":
        receive(f);
        break;
      case "finish":
      case "stopOK": {
        const r = runs.find((x) => x.id === i);
        if (!r || r.st !== 3) throw Error("Lượt này đã kết thúc.");
        if (k === "finish") finish(r);
        else r.st = 4;
        write((k === "finish" ? "Chạy " : "Dừng ") + r.ref);
        render();
        detailRun(i);
        break;
      }
      case "stop":
        confirmIt(
          "Dừng lượt đang chờ?",
          "Lượt #" + (i + 1001) + " sẽ không chạy các hành động tiếp theo.",
          "stopOK:" + i,
        );
        break;
      case "checkForm":
        checkForm();
        break;
      case "plusCheck":
        readChecks();
        filters.push({ field: 2, op: 4, value: "0" });
        drawChecks();
        break;
      case "minusCheck":
        readChecks();
        filters.splice(i, 1);
        drawChecks();
        break;
      case "applyChecks": {
        readChecks();
        let error = validate({
          ...d,
          name: d.name || "Nháp",
          checks: filters,
          any: !!actApp,
        });
        if (
          error?.includes("trường số") ||
          error?.includes("giá trị điều kiện")
        )
          return warn(error);
        d.checks = clone(filters);
        d.any = !!actApp;
        dirty();
        pop.close();
        main();
        break;
      }
      case "payload":
        dialog(
          "Dữ liệu phiếu thử",
          payloadForm(currentEvent()) +
            modalEnd("payloadOK", "Dùng để kiểm tra"),
        );
        break;
      case "payloadOK":
        selectedData = getData();
        tested = "";
        pop.close();
        testDraft();
        break;
      case "publish":
        if (tested === "ok" && valid()) beforePublish();
        break;
      case "publishOK": {
        if (tested !== "ok" || !valid() || !editor) return;
        const item = by(editor.id);
        if (!item?.draft) return;
        if (item.live) item.old.unshift({ v: item.ver, def: clone(item.live) });
        item.ver++;
        item.live = clone(d);
        item.on = true;
        item.draft = null;
        item.changed = stamp();
        item.logs.unshift(stamp() + " · Đã áp dụng V" + item.ver);
        write("Áp dụng " + item.live.name + " V" + item.ver);
        editor = null;
        go("flows");
        flow(item.id);
        break;
      }
      case "prevVersion":
        dialog(
          "Phiên bản V" + b,
          describe(f.old.find((x) => x.v === +b).def) +
            B("Quay lại", "flow:" + i, "ArrowLeft"),
        );
        break;
      case "newMap":
        draftIndex = -1;
        diagramForm();
        break;
      case "pickMap":
        draftIndex = boardId;
        diagramForm();
        break;
      case "mapSave": {
        const ids = [...pop.querySelectorAll("[name=df]:checked")].map(
            (x) => +x.value,
          ),
          name = $("diag").value.trim();
        if (!ids.length || !name) return warn("Cần tên và ít nhất một luồng.");
        if (
          rooms.some(
            (r, index) => index !== draftIndex && fold(r.name) === fold(name),
          )
        )
          return warn("Tên sơ đồ đã được dùng.");
        const path =
          draftIndex === -1
            ? ids
            : diagram
                .filter((x) => ids.includes(x))
                .concat(ids.filter((x) => !diagram.includes(x)));
        if (
          hasLoop([
            ...rooms.filter((_, j) => j !== draftIndex).map((r) => r.path),
            path,
          ])
        )
          return warn("Liên kết tạo vòng lặp. Hãy đổi lựa chọn.");
        boardId = draftIndex < 0 ? rooms.length : draftIndex;
        diagramName = name;
        diagram = path;
        rooms[boardId] = { name, path, date: stamp() };
        write("Lưu sơ đồ " + name);
        pop.close();
        main();
        break;
      }
      case "appScope":
        appScope = i;
        pg = 0;
        main();
        break;
      case "appState":
        filter = i === 1 ? "Đã duyệt" : "Chờ duyệt";
        appScope = 0;
        pg = 0;
        main();
        break;
      case "integration":
        intForm();
        break;
      case "saveInt": {
        const n = $("intname").value.trim(),
          code = $("intcode").value.trim().toUpperCase(),
          event = $("intEvent").value.trim(),
          action = $("intAction").value.trim();
        if (
          !n ||
          !/^[A-Z][A-Z0-9_]{1,27}$/.test(code) ||
          integrations.some((x) => x.code === code)
        )
          return warn(
            "Cần tên và mã chưa dùng, 2–28 ký tự A–Z, số, gạch dưới, bắt đầu bằng chữ.",
          );
        if (!event || !action || !appIcon)
          return warn("Bổ sung sự kiện, hành động và chọn logo hợp lệ.");
        integrations.unshift({
          n,
          code,
          event,
          action,
          auth: $("auth").value,
          created: today,
          owner: actor,
          icon: appIcon,
          desc: $("intdesc").value.trim(),
          state: "Chờ duyệt",
        });
        write("Đề nghị kết nối " + code);
        go("connect");
        toast("Đã chuyển chờ duyệt mẫu");
        break;
      }
      case "int":
        integrationDetail(i);
        break;
      case "approve":
      case "decline": {
        const item = integrations[i];
        requireActor(actor, "approve", item.owner);
        if (item.state !== "Chờ duyệt") return warn("Trạng thái đã thay đổi.");
        confirmIt(
          k === "approve" ? "Duyệt ứng dụng?" : "Trả lại hồ sơ?",
          esc(item.n) +
            " · Chỉ duyệt khai báo trong bản thử. Không cấp kết nối thật.",
          "decide:" + i + ":" + k,
        );
        break;
      }
      case "decide": {
        const item = integrations[i];
        requireActor(actor, "approve", item.owner);
        if (item.state !== "Chờ duyệt") return;
        item.state = b === "approve" ? "Đã duyệt" : "Trả lại";
        write(item.state + " · " + item.code);
        pop.close();
        go("connect");
        break;
      }
      case "probe": {
        const x = integrations[i];
        $("probe").textContent =
          x.code && x.auth && (x.desc || (x.event && x.action))
            ? "Đủ thông tin khai báo. Chưa thử mạng."
            : "Chưa đủ trường.";
        break;
      }
      case "adminTab":
        configTab = i;
        q = "";
        pg = 0;
        main();
        break;
      case "addUser":
        picked = [];
        pickUser();
        break;
      case "backUser":
        pickUser();
        break;
      case "nextUser":
        if (picked.length) peopleForm(-1);
        break;
      case "editUser":
        peopleForm(i);
        break;
      case "saveUser": {
        const roles = [...pop.querySelectorAll("[name=roles]:checked")]
            .map((x) => roleList[+x.value])
            .join(", "),
          state = $("userStatus").value;
        if (!roles) return warn("Chọn ít nhất một vai trò.");
        const next = clone(people);
        if (i < 0) {
          for (const p of staff().filter((x) => picked.includes(x.id)))
            if (!next.some((y) => y[0] === p.id))
              next.push([p.id, p.name, roles, p.org, p.title, state]);
        } else {
          next[i][2] = roles;
          next[i][5] = state;
        }
        if (
          !next.some((r) => r[2].includes(roleList[0]) && r[5] === "Đang dùng")
        )
          return warn("Cần giữ ít nhất một quản trị hệ thống đang dùng.");
        people = next;
        write("Cập nhật quyền mẫu · " + roles);
        usersOrg = usersRole = usersState = "";
        go("settings");
        break;
      }
      case "remove": {
        try {
          safeRoles(
            people.map((x) => (x[5] === "Đang dùng" ? x : ["", "", ""])),
            i,
          );
        } catch (e) {
          return dialog("Giữ quản trị cuối cùng", esc(e.message));
        }
        confirmIt(
          "Gỡ quyền Workflow?",
          esc(people[i][1]) +
            " sẽ mất quyền trong bản thử. Hồ sơ nhân viên được giữ nguyên.",
          "removeOK:" + i,
          "Gỡ quyền",
        );
        break;
      }
      case "removeOK":
        safeRoles(
          people.map((x) => (x[5] === "Đang dùng" ? x : ["", "", ""])),
          i,
        );
        people.splice(i, 1);
        write("Gỡ quyền ứng dụng mẫu");
        pop.close();
        main();
        break;
      case "policy":
        profile.rules = Array.from(
          { length: 4 },
          (_, j) => $("policy" + j).value,
        );
        write("Lưu quy tắc đề nghị hủy");
        toast("Đã lưu trên máy");
        break;
      case "savePrefs":
        preference.notify = $("notify").checked;
        preference.apps = [
          ...host.querySelectorAll("[name=notifyApp]:checked"),
        ].map((x) => +x.value);
        write();
        render();
        toast("Đã lưu tùy chọn");
        break;
      case "preferences":
        configTab = 2;
        go("settings");
        break;
      case "alerts":
        alerts();
        break;
      case "unread":
        unreadOnly = !unreadOnly;
        alerts();
        break;
      case "readAll":
        preference.read.push(...unread().map((r) => r.ref + "-" + r.id));
        write();
        onNotice(0);
        alerts();
        break;
      case "msg": {
        let r = runs.find((x) => x.id === i);
        if (unread().includes(r)) {
          preference.read.push(r.ref + "-" + r.id);
          write();
          onNotice(unread().length);
        }
        detailRun(i);
        break;
      }
    }
  }

  function guard(fn) {
    return (...args) => {
      try {
        if (!disabled) fn(...args);
      } catch (e) {
        fault(e);
      }
    };
  }
  const editingLayout = () => !!host.querySelector('#overviewBoard .vk-board[data-edit="true"]');
  let afterEdit = "";
  const open = guard((cmd) => {
    if (cmd==="leaveBoard") {
      const next=afterEdit;
      afterEdit="";
      pop.close();
      if (next) {
        // Return to the saved view before opening a form that might not navigate.
        main();
        command(next);
      }
      return;
    }
    if (editingLayout() && cmd!=="close" && cmd!=="menu") {
      afterEdit=cmd;
      return confirmIt("Rời chế độ chỉnh bố cục?",
        "Các thay đổi chưa lưu sẽ bị bỏ. Chọn Quay lại để tiếp tục sắp xếp và lưu.",
        "leaveBoard","Bỏ thay đổi");
    }
    island.parentNode
      ?.querySelectorAll(":popover-open")
      .forEach((x) => x.hidePopover());
    command(cmd);
  });
  listen(host, "click", (e) => {
    let t = e.target.closest("[data-c]");
    if (t && !t.disabled) {
      if (t.dataset.c === "reload") location.reload();
      else open(t.dataset.c);
    }
  });
  listen(document, "keydown", (e) => {
    if(e.key==="Escape"&&pop.open){e.preventDefault();pop.close();return}
    if (!pop.open && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      open("search");
    }
    if (e.key === "/" && e.target.id === "message" && !pop.open) {
      e.preventDefault();
      host.querySelector('.pill[data-c^="insert:"]')?.focus();
    }
  });
  listen(
    host,
    "input",
    guard((e) => {
      const { id, value } = e.target;
      if (id === "q") {
        let pos = e.target.selectionStart;
        q = value;
        pg = 0;
        main();
        $("q").focus();
        $("q").setSelectionRange(pos, pos);
      } else if (id === "searchQ") quick();
      else if (id === "flowName") {
        editor.d.name = value;
        dirty();
      } else if (id === "message") {
        editor.d.steps[selected].body = value;
        dirty();
        $("previewText").textContent = fill(value);
      } else if (id === "findStaff") filterStaff();
      else if (id === "cq")
        pop
          .querySelectorAll("[data-col]")
          .forEach(
            (x) =>
              (x.style.display = fold(x.innerText).includes(fold(value))
                ? ""
                : "none"),
          );
    }),
  );
  function filterStaff() {
    pop
      .querySelectorAll(".person")
      .forEach(
        (x) =>
          (x.style.display =
            fold(x.innerText).includes(fold($("findStaff").value)) &&
            (!$("orgFilter").value || x.dataset.org === $("orgFilter").value)
              ? ""
              : "none"),
      );
  }
  listen(
    host,
    "change",
    guard((e) => {
      const { id, value: v, dataset: t, checked } = e.target,
        x = +v;
      if (t.pick !== undefined) {
        const n = +t.pick;
        chosen = checked ? [...chosen, n] : chosen.filter((k) => k !== n);
        main();
        return;
      }
      if (t.column !== undefined) {
        const n = +t.column;
        pickCol = checked ? [...pickCol, n] : pickCol.filter((k) => k !== n);
        columns();
        return;
      }
      if (id === "batch" && e.target.files[0]) {
        void readBatch(e.target);
        return;
      }
      if (id === "allDuplicates" || t.duplicate !== undefined) {
        if (id === "allDuplicates")
          for (const item of pop.querySelectorAll("[data-duplicate]"))
            item.checked = checked;
        reviewControls();
        return;
      }
      if (id === "intLogo") {
        loadIcon(e.target.files[0]).catch(() => warn("Không đọc được logo."));
        return;
      }
      if (id === "orgFilter") {
        filterStaff();
        return;
      }
      if (e.target.name === "member") {
        picked = [...pop.querySelectorAll("[name=member]:checked")].map(
          (x) => x.value,
        );
        $("continueUser").disabled = !picked.length;
        return;
      }
      if (id === "org" || id === "urole" || id === "ustate") {
        if (id === "org") usersOrg = v;
        if (id === "urole") usersRole = v;
        if (id === "ustate") usersState = v;
        pg = 0;
        main();
        return;
      }
      if (/^op\d+$/.test(id)) {
        readChecks();
        drawChecks();
        return;
      }
      if (id === "diagram") {
        boardId = x;
        diagram = rooms[x].path;
        diagramName = rooms[x].name;
        main();
        return;
      }
      if (id === "extra" || id === "fixes") {
        let list = assignPoint("BG-001", "", true, []);
        for (let j = 0; j < Number($("fixes").value); j++)
          list = assignPoint("BG-001", "", true, list);
        list = assignPoint(
          "BG-001",
          "PS-1",
          $("extra").selectedIndex === 2,
          list,
        );
        const n = list.length > 1 ? 2 : 0;
        $("points").textContent =
          $("fixes").value +
          " lần làm lại · Việc gốc 5 điểm + phát sinh " +
          n +
          " điểm = " +
          (5 + n) +
          " điểm";
        return;
      }

      if ((id==="range" || id==="source") && editingLayout()) {
        e.target.value=id==="range"?range:source;
        return toast("Lưu hoặc hủy bố cục trước khi đổi bộ lọc.");
      }
      if (id === "range") {
        if (v === "custom") {
          e.target.value = range;
          const dateField = (k, t, val) =>
            field(
              t,
              `<input id="${k}" type="date" min="${date(59)}" max="${date(0)}" value="${val}">`,
            );
          dialog(
            "Chọn khoảng thời gian",
            dateField("start", "Từ ngày", date(days[1])) +
              dateField("end", "Đến ngày", date(days[0])) +
              modalEnd("custom", "Áp dụng"),
          );
        } else {
          days = [0, v === "month" ? Number(today.slice(-2)) - 1 : x - 1];
          range = v;
          pg = 0;
          render();
        }
      } else if (["filter", "source", "size"].includes(id)) {
        if (id === "filter") filter = v;
        if (id === "source") source = v;
        if (id === "size") size = x;
        pg = 0;
        main();
      } else if (view === "edit") {
        let d = editor.d;
        if (id === "scenario") {
          scenario = x;
          selectedData = null;
          tested = "";
          main();
          return;
        }
        if (id === "folderName") d.folder = v;
        else if (id === "evApp") {
          d.app = x;
          d.ev = 0;
        } else if (id === "event") d.ev = x;
        else if (id === "cond") d.cond = x;
        else if (id === "branch") d.steps[selected].otherwise = !!x;
        else if (id === "personTo") d.steps[selected].person = v;
        else if (id === "action") {
          delete d.steps[selected].person;
          d.steps[selected].a = x;
          if (x === 5) d.steps[selected].g = 7;
          else if (d.steps[selected].g === 7) d.steps[selected].g = 0;
        } else if (id === "group") d.steps[selected].g = x;
        else return;
        dirty();
        main();
      }
    }),
  );

  let colDragged;
  listen(host, "dragstart", (e) => {
    const t = e.target.closest("[data-col]");
    if (t) {
      colDragged = +t.dataset.col;
      e.dataTransfer.setData("text/plain", t.dataset.col);
      return;
    }
    let n = e.target.closest("[data-index]");
    if (manager && n) {
      drag = +n.dataset.index;
      e.dataTransfer.setData("text/plain", String(drag));
      n.classList.add("moving");
    }
  });
  listen(host, "dragover", (e) => {
      if (e.dataTransfer?.types.includes("Files") && view==="flows" && !pop.open) {
        e.preventDefault();
        const allowed = manager && !disabled && !!e.target.closest("main");
        host.classList.toggle("file-over",allowed);
        e.dataTransfer.dropEffect = allowed ? "copy" : "none";
        return;
      }
    let n = e.target.closest("[data-index],[data-col]");
    if (n && (drag !== null || colDragged)) {
      e.preventDefault();
      n.classList.add("over");
    }
  });
  listen(host,"dragleave",e=>{if (!host.contains(e.relatedTarget)) host.classList.remove("file-over");});
  listen(window,"blur",()=>host.classList.remove("file-over"));
  listen(host, "dragleave", (e) =>
    e.target.closest("[data-index],[data-col]")?.classList.remove("over"),
  );
  listen(
    host,
    "drop",
    guard((e) => {
      host.classList.remove("file-over");
      if (e.dataTransfer?.types.includes("Files") && view==="flows" && !pop.open) {
        e.preventDefault();
        if (!manager || !e.target.closest("main")) return;
        const files=e.dataTransfer.files;
        if (files.length!==1 || !/\.(csv|xlsx)$/i.test(files[0].name) || !files[0].size || files[0].size>2*1024*1024)
          return toast("Chọn một tệp XLSX hoặc CSV có dữ liệu, tối đa 2 MB.");
        open("import");
        const input=$("batch");
        if (input) {input.files=files;void readBatch(input);}
        return;
      }
      let n = e.target.closest("[data-index]"),
        col = e.target.closest("[data-col]");
      if (col && colDragged) {
        e.preventDefault();
        let a = pickCol.indexOf(colDragged),
          b = pickCol.indexOf(+col.dataset.col);
        if (a > 0 && b > 0) {
          pickCol.splice(b, 0, pickCol.splice(a, 1)[0]);
          columns();
        }
        colDragged = null;
      }
      if (n && drag !== null && manager) {
        e.preventDefault();
        move(drag, +n.dataset.index);
      }
      drag = null;
    }),
  );
  listen(host, "dragend", () => {
    drag = null;
    colDragged = null;
    host
      .querySelectorAll("[data-index],[data-col]")
      .forEach((n) => n.classList.remove("over", "moving"));
  });
  listen(
    window,
    "storage",
    guard((e) => {
      if (![STORE, LAB].includes(e.key)) return;
      if (view === "edit" || editingLayout() || pop.open)
        fault(new Error("Một thẻ khác đã thay đổi"));
      else {
        restore();
        render();
      }
    }),
  );
  try {
    restore();
    const params = new URLSearchParams(location.search),
      wanted = params.get("studio");
    if (nav.some((x) => x[0] === wanted && !operations.includes(wanted)))
      view = wanted;
    const interval = params.get("days")?.split("-").map(Number);
    if (
      interval?.length === 2 &&
      interval.every((x) => Number.isInteger(x) && x >= 0 && x < 60) &&
      interval[1] >= interval[0]
    ) {
      days = interval;
      range = params.get("range") || "7";
    }
    filter = params.get("state") || "";
    source = apps.some((_,i)=>String(i)===params.get("source")) ? params.get("source") : "";
    if(view==="settings" && params.get("section")==="layout") configTab=4;
    size = view === "connect" ? 30 : view === "settings" ? 15 : 25;
    render();
  } catch (e) {
    disabled = true;
    host.innerHTML =
      '<div role="alert" class="box pad stack"><b>Chưa mở được sổ Workflow.</b><p>Dữ liệu cũ vẫn được giữ. Kiểm tra quyền lưu của trình duyệt.</p><button data-c="reload">Thử lại</button></div>';
    console.error(e.message);
  }
  return { open, dispose: stop };
}
