import seed from "./examples.json";
import {
  reconcile,
  readGrid,
  calculateExample,
  reconcilePoints,
} from "./reconcile.mjs";
import { skin } from "./skin";

// Isolate preview controls, focus, and delegated events from the suite launcher.
export function mountDesk(host, legacy, onRole) {
  const island = document.createElement("div");
  island.style.height = "100%";
  host.replaceChildren(island);
  const root = island.attachShadow({ mode: "open" });
  const container = document.createElement("div");
  container.className = "payrollUX";
  const styles = document.createElement("style");
  styles.textContent = skin;
  container.innerHTML = `<div class="paybar"><div class="profile"><span>Dữ liệu mẫu</span><select id="role" aria-label="Góc nhìn mẫu"></select></div><a href="" id="legacy">Bảng lương kỳ<span> ↗</span></a><button class="iconbtn" data-act="help" aria-label="Hướng dẫn" id="help"></button></div><div class="app"><aside><nav id="nav" aria-label="Tiền lương"></nav><div class="navhint"><b>Dữ liệu minh họa</b>Tách khỏi hệ thống thật. Các thay đổi chỉ tồn tại đến khi tải lại.</div></aside><main><div class="navi"><select id="navmobile" aria-label="Mở phân hệ"></select></div><div id="title"></div><div id="flash" class="notice callout blue" role="status"></div><section id="view"></section><footer><span>VinaKIN · Không nhập thông tin cá nhân hoặc lương thật</span><button data-act="reset" class="link">Đặt lại bản thử</button></footer></main></div>
<dialog id="decision" aria-labelledby="questionTitle"></dialog><dialog id="popup" aria-labelledby="dialogtitle"></dialog>
`;
  root.append(styles, container);
  root.getElementById("legacy").href = legacy;
  const abort = new AbortController();
  const listen = (type, callback) =>
    root.addEventListener(type, callback, { signal: abort.signal });

  // Keep the real search field visible to the suite's keyboard and focus handlers.
  const search = document.createElement("input");
  search.id = "search";
  search.type = "search";
  search.slot = "pay-search";
  search.placeholder = "Tìm theo tên, mã hoặc công thức…";
  search.setAttribute("aria-label", "Tìm kiếm");
  const $ = (id) =>
      id === "search" ? island.querySelector("#search") : root.getElementById(id),
    E = (x) =>
      String(x ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;"),
    fmt = (n) => BigInt(n).toLocaleString("vi-VN") + " đ",
    fold = (t) =>
      t
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replaceAll("đ", "d");
  const paths = {
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    box: "M3 6l9-4 9 4-9 4zM3 11l9 4 9-4M3 16l9 4 9-4",
    doc: "M5 3h10l4 4v14H5zM8 11h8M8 15h5M14 3v5h5",
    tick: "M4 13l5 5L20 6",
    alert: "M12 3L2 21h20zM12 10v4m0 3v.3",
    edit: "M5 15l12-12 4 4-12 12-6 2zM14 6l4 4M14 20h7",
    calc: "M5 2h14v20H5zM8 6h8v2H8zM9 12h.1M15 12h.1M9 16h.1M15 16h.1",
    slip: "M4 2l4 2 4-2 4 2 4-2v20l-4-2-4 2-4-2-4 2zM8 8h8M8 12h8M8 16h4",
    mail: "M3 5h18v14H3zM3 6l9 7 9-7",
    eye: "M2 12Q12-4 22 12Q12 28 2 12zM9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0",
    help: "M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 17v.1",
    tune: "M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M9 4h4v4H9zM14 10h4v4h-4zM6 16h4v4H6z",
    add: "M12 5v14M5 12h14",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    db: "M3 6Q3 2 12 2Q21 2 21 6v12q0 4-9 4t-9-4zM3 6q0 4 9 4t9-4M3 12q0 4 9 4t9-4",
    close: "M6 6l12 12M18 6L6 18",
    back: "M14 6l-6 6 6 6",
    right: "M10 6l6 6-6 6",
    clock: "M12 2a10 10 0 1 0 .01 0M12 6v6l4 2",
  };
  const ic = (n, w = 18) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" width="${w}" height="${w}" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
  const B = (text, act, cl = "", off = false) =>
      `<button type="button" class="${cl}" data-act="${act}" ${off ? "disabled" : ""}>${text}</button>`,
    tag = (t, c = "gray") => `<span class="pill ${c}">${E(t)}</span>`,
    op = (opts, x) =>
      opts
        .map(
          (a) =>
            `<option ${a === x ? "selected" : ""} value="${E(a)}">${E(a)}</option>`,
        )
        .join(""),
    sel = (id, label, opts, x) =>
      `<label>${label}<select id="${id}">${op(opts, x)}</select></label>`,
    field = (id, name, val = "", extra = "") =>
      `<label>${name}<input id="${id}" value="${E(val)}" ${extra}></label>`,
    info = (t, c = "blue") => `<div class="callout ${c}">${t}</div>`,
    row = (t, d = "", end = "", icon = "") =>
      `<div class="listrow">${icon ? `<span class="medal blue">${ic(icon)}</span>` : ""}<div class="grow"><b>${t}</b><small>${d}</small></div>${end}</div>`,
    tabs = (items, idx, act) =>
      `<div class="tabs">${items.map((t, i) => B(E(t), act + ":" + i, i === idx ? "on" : "")).join("")}</div>`,
    nav = (k, t, cl = "link") => B(t, "go:" + k, cl);
  const menu = [
    ["period", "grid", "Kỳ lương"],
    ["source", "db", "Dữ liệu đầu vào"],
    ["parts", "box", "Thành phần lương"],
    ["templates", "doc", "Mẫu bảng lương"],
    ["check", "calc", "Kiểm tra thực lĩnh"],
    ["release", "mail", "Phát hành phiếu"],
    ["mine", "slip", "Phiếu lương của tôi"],
    ["settings", "tune", "Thiết lập"],
    ["audit", "alert", "Vướng mắc & đề xuất"],
  ];
  const types = [...new Set(seed.company.map((x) => x.type))],
    roles = ["Kế toán", "Giám đốc", "Nhân sự", "Nhân viên"];
  const initial = () => ({
    rows: structuredClone(seed.company),
    area: "period",
    role: 0,
    q: "",
    type: "Tất cả loại",
    status: "Đang theo dõi",
    filter: 0,
    page: 0,
    changed: [],
    hide: true,
    advance: 300000,
    canEarn: true,
    receipt: false,
    correction: 0,
    stage: 0,
    imported: false,
    job: 0,
    revision: 1,
    note: "",
    confirm: false,
    sliptab: 0,
    detail: false,
    category: 0,
    tab: 0,
    priority: true,
    template: 0,
    order: [
      "Tổng thu nhập",
      "Tổng khấu trừ",
      "Lương kỳ này",
      "Tạm ứng",
      "Thực lĩnh",
    ],
    inquiry: "",
    selectedPeriod: 11,
    archive: {},
    settingLink: false,
    filters: {},
    selected: [],
    columns: ["info", "nature", "type", "state"],
    size: 20,
    display: { density: "Vừa", motion: "Theo thiết bị", zero: false },
    bin: [],
    scope: 0,
    lots: [],
    hold: [],
    extra: 0,
    receiptSource: "",
    revisionNo: 1,
    reason: "",
    prevEvents: [],
  });
  let s = initial(),
    dirty = false,
    active = null,
    drag = null;
  const visible = () =>
      menu.filter(([key]) =>
        [
          [
            "period",
            "source",
            "parts",
            "templates",
            "check",
            "release",
            "mine",
            "settings",
            "audit",
          ],
          ["period", "check", "mine", "settings", "audit"],
          ["source", "release", "mine", "settings", "audit"],
          ["mine"],
        ][s.role].includes(key),
      ),
    pick = (id) => s.rows.find((r) => r.id === id),
    issues = (x) =>
      Object.hasOwn(seed.review, x.id) ? seed.review[x.id] : null,
    refs = (x) => x.f?.match(/[A-ZĐ_][A-ZĐ0-9_]*/g) || [],
    self = (x) => seed.systemMarkers.includes(x.id) && x.f === "=" + x.id;
  const slipRefs = (id) =>
      seed.slip.filter((x) => x.mapping.split(" + ").includes(id)),
    uses = (id) => s.rows.filter((x) => x.id !== id && refs(x).includes(id)),
    blocked = (r) =>
      r.source === "Mặc định" ||
      slipRefs(r.id).length > 0 ||
      uses(r.id).length > 0 ||
      !!issues(r) ||
      s.lots.some((entry) => entry.code === r.id);
  const shown = (value) => (s.hide ? "••••••" : fmt(value));
  function popup(title, body, bar = "") {
    const d = $("popup");
    d.className = "";
    dirty = false;
    d.innerHTML = `<div class="row modalhead"><h2 class="grow" id="dialogtitle">${E(title)}</h2>${B(ic("close") + "<span>Đóng</span>", "close", "link")}</div><div class="modalbody stack">${body}<div class="error" id="err" role="alert"></div></div>${bar ? `<div class="row modalbar">${bar}</div>` : ""}`;
    if (!d.open) d.showModal();
    else d.querySelector(".modalhead button").focus();
    d.scrollTop = 0;
    if (d.querySelector(".modalbody"))
      d.querySelector(".modalbody").scrollTop = 0;
  }
  function closeDialog(force = false) {
    if (dirty && !force) {
      decision(
        "Bỏ các thay đổi chưa lưu?",
        "Các trường đang nhập sẽ được bỏ. Bạn có thể ở lại để tiếp tục sửa.",
        () => closeDialog(true),
        "Bỏ thay đổi",
      );
      return false;
    }
    $("popup").close();
    dirty = false;
    return true;
  }
  $("popup").addEventListener("cancel", (e) => {
    e.preventDefault();
    closeDialog();
  });
  function error(t) {
    $("err").textContent = t;
    $("err").scrollIntoView({ block: "nearest" });
  }
  function tell(t) {
    $("flash").textContent = t;
  }
  function jump(key, msg = "") {
    if (!visible().some((x) => x[0] === key)) return;
    closeDialog(true);
    s.area = key;
    s.selected = [];
    s.hide = true;
    s.detail = false;
    render(msg);
  }
  function roleTo(i, area, msg = "") {
    s.role = i;
    s.selected = [];
    s.hide = true;
    s.detail = false;
    closeDialog(true);
    s.area = visible().some((x) => x[0] === area) ? area : visible()[0][0];
    render(msg);
  }
  function showStat(a, b, c, icon, i) {
    return B(
      `<span class="medal ${c}">${ic(icon, 21)}</span><span><small>${a}</small><b>${b}</b></span>`,
      "filter:" + i,
      "stat" + (s.filter === i ? " on" : ""),
    );
  }
  const rank = (r) => Object.keys(seed.review).indexOf(r.id);
  function parts() {
    const a = s.rows;
    return `<div class="stack"><div class="dash">${showStat("Trong công ty", a.length, "blue", "box", 0)}${showStat("Cần rà soát", a.filter(issues).length, "amber", "alert", 1)}${showStat("Có công thức", a.filter((x) => x.f).length, "green", "calc", 2)}${showStat("Tự thêm", a.filter((x) => x.source === "Tự thêm").length, "gray", "edit", 3)}</div>
 <div class="card data"><div class="tools"><slot name="pay-search"></slot><select id="type" aria-label="Loại">${op(["Tất cả loại", ...types], s.type)}</select><select aria-label="Trạng thái" id="status">${op(["Đang theo dõi", "Ngừng theo dõi", "Mọi trạng thái"], s.status)}</select>${B(ic("tune") + (s.priority ? " Ưu tiên" : " A–Z"), "sort", "iconbtn")}${B("Bộ lọc", "filterPanel", "iconbtn")}${B("Cột", "columns", "iconbtn")}${B("Xuất CSV", "export", "iconbtn")}</div>
 <div id="results"></div></div><div class="flex muted">Mã và giá trị mẫu · Nhãn cần rà là đề xuất kiểm tra, chưa thay đổi chính sách.</div></div>`;
  }
  function part(id) {
    const r = pick(id),
      u = uses(id),
      p = slipRefs(id),
      w = issues(r),
      inbound = self(r) ? [] : refs(r);
    popup(
      r.name,
      `<div class="flex">${tag(r.source, "blue")}${tag(r.off ? "Ngừng theo dõi" : r.draft ? "Bản nháp" : "Đang theo dõi", r.off ? "gray" : "green")}${tag(r.type)}${tag(r.nature)}${tag(r.unit)}</div>
 <div><small>Mã thành phần</small><code>${E(r.id)}</code></div>
 ${w ? info(`<b>${E(w[0])}</b>${E(w[1])}`, "amber") + info("<b>Đề xuất xử lý</b>" + E(w[2])) : ""}
 <div><h3>Giá trị và cách tính</h3><div class="code">${self(r) ? "Hàm hệ thống cần liên kết với quy tắc theo kỳ" : E(r.f || "Chưa có công thức · Cần xác định nguồn")}</div></div>
 ${id.startsWith("HH_B2B") ? info("Kiểm tra điều kiện thu tiền trước khi đưa vào thu nhập. Lấy cơ sở trước VAT, phân chia theo người và chỉ trả khi đã thu đủ. Tỷ lệ trong tên là dữ liệu tham chiếu.") : ""}
 <div><h3>Đang được dùng ở đâu?</h3>${row("Mẫu phiếu 31 dòng", p.map((t) => "Dòng " + t.order + " · " + E(t.label)).join(" • ") || "Chưa có ánh xạ trực tiếp", tag(p.length + " dòng"))}${row("Công thức tham chiếu trực tiếp", u.map((z) => E(z.name)).join(" · ") || "Chưa thấy trong danh mục", tag(u.length + " mã"))}${inbound.length ? row("Dữ liệu cần để tính", inbound.map(E).join(" · ")) : ""}${row("Phạm vi", E(r.scope || "Toàn công ty") + " · " + E(r.date || "Chưa đặt ngày hiệu lực"))}</div>
 ${r.tax ? info("Thuế tham chiếu · " + E(r.tax) + " · Chưa áp dụng vào kỳ.") : ""}
 ${r.draft ? info("Nháp trong phiên · Chưa tham gia kỳ lương. Có thể chỉnh sửa mà không đổi mã tham chiếu.") + B(ic("edit") + " Sửa bản nháp", "edit:" + id, "secondary") + (blocked(r) ? "" : B("Chuyển vào thùng rác", "delete:" + id, "danger")) : ""}
 ${blocked(r) ? "<small>Đang bảo vệ mã tham chiếu, mã cần rà hoặc mã có tham chiếu. Phải kiểm tra cả mẫu và kỳ ở máy chủ trước khi thay đổi trạng thái thật.</small>" : ""}`,
      `<div class="flex">${B(r.off ? "Theo dõi lại" : "Ngừng theo dõi", "pause:" + id, "danger", blocked(r) && !r.off)}${r.f && !self(r) ? B("Nhân bản", "clone:" + id) : ""}</div>${r.f && !self(r) ? B("Thử công thức", "test:" + id, "primary") : B("Tạo bản nháp từ mục này", "clone:" + id, "primary")}`,
    );
    $("popup").className = "drawer";
  }
  function library() {
    const a = seed.available.filter((r) => !pick(r.id));
    popup(
      "Thêm từ danh mục hệ thống",
      `<p class="note">Chỉ hiển thị ${a.length} mục có trong tệp và chưa thêm. Hai mục thư viện không dùng để bù số mục còn thiếu.</p>${a.map((x) => `<div class="subtle"><label class="check"><input type="checkbox" class="lib" value="${x.id}">${E(x.name)}</label><small>${E(x.id)} · ${E(x.unit)}</small></div>`).join("")}`,
      B("Hủy", "close") +
        B("Thêm vào danh mục mẫu", "addLib", "primary", !a.length),
    );
  }

  const sampleValues = {
    NHOM_D: 10000000,
    NHOM_C: 10000000,
    NHOM_A: 10000000,
    NHOM_B: 10000000,
    LUONG_CO_BAN: 8000000,
    PHU_CAP: 600000,
    LUONG_HIEU_SUAT: 400000,
    SO_CONG_CHUAN: 26,
    SO_NGAY_NGHI_KHONG_LUONG: 1,
    DOANH_SO_THUC_TE: 40000000,
    DOANH_SO_MUC_TIEU: 50000000,
    TAM_UNG: 300000,
    TONG_THU_NHAP: 10000000,
    TONG_KHAU_TRU: 600000,
    LUONG_DONG_BH: 8000000,
    TY_LE_HUONG_LUONG: 1,
    TONG_CONG_HUONG_LUONG_CONG_CHUAN_THEO_THANG: 26,
    SO_SAN_PHAM_THUC_TE: 31,
    SO_SAN_PHAM_MUC_TIEU: 28,
    SO_NGUOI_PHU_THUOC: 1,
  };
  function compute(code, src, override = {}) {
    const deps = new Set(),
      trace = [],
      cache = {};
    let seen = 0;
    const frac = (a, b = 1n) => {
      if (b === 0n)
        throw Error("Mẫu số bằng 0. Kiểm tra công chuẩn hoặc chỉ tiêu.");
      if (a.toString().length > 250 || b.toString().length > 250)
        throw Error("Biểu thức quá lớn cho bản thử.");
      return b < 0n ? [-a, -b] : [a, b];
    };
    function calc(id, f) {
      if (trace.includes(id))
        throw Error("Vòng lặp · " + [...trace, id].join(" → "));
      if (trace.length > 18 || ++seen > 200) throw Error("Công thức quá sâu.");
      trace.push(id);
      if (!f.startsWith("=")) throw Error("Công thức phải bắt đầu bằng dấu =");
      if (f.length > 360) throw Error("Công thức quá dài cho bản thử.");
      const raw = f.slice(1).trim(),
        t = raw.match(/[A-ZĐ_][A-ZĐ_0-9]*|\d+(?:[.,]\d+)?|\S/g) || [];
      let i = 0;
      function atom() {
        const k = t[i++];
        let v;
        if (k === "+" || k === "-") {
          let [a, b] = atom();
          return [k === "-" ? -a : a, b];
        }
        if (k === "(") {
          v = sum();
          if (t[i++] !== ")") throw Error("Thiếu dấu đóng ngoặc.");
        } else if (k && /^\d/.test(k)) {
          const [a, b = ""] = k.split(/[.,]/);
          v = frac(BigInt(a + b), 10n ** BigInt(b.length));
        } else if (k && /^[A-ZĐ_]/.test(k)) {
          if (trace.includes(k))
            throw Error("Vòng lặp · " + [...trace, k].join(" → "));
          const r = pick(k);
          if (!r) throw Error("Mã chưa có trong danh mục · " + k);
          if (r.off) throw Error("Đã ngừng theo dõi · " + k);
          if (["Ngày", "Chữ"].includes(r.unit))
            throw Error(
              "Không dùng " + k + " làm số. Kiểu hiện tại là " + r.unit + ".",
            );
          deps.add(k);
          if (Object.hasOwn(override, k)) v = frac(BigInt(override[k]));
          else if (Object.hasOwn(cache, k)) v = cache[k];
          else if (Object.hasOwn(sampleValues, k))
            v = frac(BigInt(sampleValues[k]));
          else if (r.f && !self(r)) v = calc(k, r.f);
          else
            throw Error(
              "Thiếu đầu vào mẫu cho " + k + ". Không tự gán bằng 0.",
            );
          cache[k] = v;
        } else throw Error("Cần giá trị, mã viết hoa hoặc dấu ngoặc.");
        if (t[i] === "%") {
          i++;
          v = frac(v[0], v[1] * 100n);
        }
        return v;
      }
      function mul() {
        let [a, b] = atom();
        while (t[i] === "*" || t[i] === "/") {
          const op = t[i++],
            [c, d] = atom();
          [a, b] = op === "*" ? frac(a * c, b * d) : frac(a * d, b * c);
        }
        return [a, b];
      }
      function sum() {
        let [a, b] = mul();
        while (t[i] === "+" || t[i] === "-") {
          const op = t[i++],
            [c, d] = mul();
          [a, b] = frac(a * d + (op === "+" ? 1n : -1n) * b * c, b * d);
        }
        return [a, b];
      }
      const ret = sum();
      if (i !== t.length)
        throw Error(
          "Kiểm tra ký hiệu " + t[i] + ". Bản thử hỗ trợ + − × ÷, ngoặc và %.",
        );
      trace.pop();
      return ret;
    }
    let [n, d] = calc(code, src),
      neg = n < 0n ? -1n : 1n;
    n = n * neg;
    return {
      value: neg * ((n * 2n + d) / (2n * d)),
      num: neg * n,
      den: d,
      inputs: [...deps],
    };
  }
  function openEditor(id, trial = false) {
    const r = pick(id) || {
      id: "",
      name: "",
      unit: "Tiền tệ",
      type: "Lương",
      nature: "Thu nhập",
      f: "",
    };
    active = { ...r, trial };
    popup(
      trial
        ? "Kiểm tra công thức"
        : id
          ? "Nhân bản thành phần"
          : "Thêm thành phần lương",
      `<div class="grid">${field("ename", "Tên thành phần *", trial ? r.name : id ? r.name + " · Bản sao" : "", trial ? "readonly" : 'maxlength="120" autofocus')}${field("eid", "Mã thành phần *", trial ? r.id : "", 'class="mono" maxlength="94" ' + (trial ? "readonly" : ""))}</div>
 ${!trial ? `<div class="grid">${sel("escope", "Đơn vị áp dụng", ["Toàn công ty", "Kinh doanh", "Kỹ thuật", "Kho"], "Toàn công ty")}${sel("etype", "Loại thành phần", types, r.type)}${sel("enat", "Tính chất", ["Thu nhập", "Khấu trừ", "Khác"], r.nature)}${sel("eunit", "Kiểu giá trị", ["Tiền tệ", "Số", "Phần trăm", "Chữ", "Ngày"], r.unit)}</div><div id="conditional" class="grid"></div>` : ""}
 <div class="subtle stack compact"><div class="row"><h3>Thử trước khi lưu</h3>${tag("Số liệu giả định", "blue")}</div>
 ${field("formula", "Giá trị theo công thức", self(r) ? "" : r.f, 'class="mono" maxlength="360" placeholder="=NHOM_C*2.4%"')}
 <div id="match" class="pos"></div>
 <small>Gõ mã hoặc chọn gợi ý. Bản thử hỗ trợ số, + − * /, ngoặc và %. Không tự coi dữ liệu thiếu là 0.</small>
 <div class="row">${B("Thử phép tính", "evaluate", "secondary")}${B("Ví dụ chia cho 0", "zero", "link")}</div><div id="calcResult" aria-live="polite"></div></div>
 ${trial ? info("Công thức gốc chỉ dùng để đối chiếu. Chạy thử không sửa kỳ hoặc thay đổi chính sách.") : `<details><summary>Hiệu lực, hiển thị và mô tả</summary><div class="grid">${field("edate", "Bắt đầu áp dụng dự kiến", "", 'type="date"')}${sel("edisplay", "Trên phiếu", ["Có", "Không", "Chỉ khi khác 0"], "Có")}${field("een", "Tên tiếng Anh")}${field("edes", "Mô tả")}</div></details>`}`,
      B("Hủy", "close") +
        (trial
          ? B("Nhân bản từ mã tham chiếu", "clone:" + id, "primary")
          : B("Lưu và thêm", "saveNew") + B("Lưu nháp", "savePart", "primary")),
    );
    if (!trial) {
      conditional();
      if (id) $("eid").focus();
    }
    matches();
    if (trial) tryFormula();
  }
  function conditional() {
    const n = $("enat").value,
      income = n === "Thu nhập",
      other = n === "Khác";
    $("eunit").disabled = !other;
    if (!other) $("eunit").value = "Tiền tệ";
    $("conditional").innerHTML =
      (income
        ? sel(
            "etax",
            "Phân loại thuế",
            ["Chưa xác định", "Chịu thuế", "Miễn toàn phần", "Miễn một phần"],
            "Chưa xác định",
          )
        : '<label class="check"><input type="checkbox" id="eoffset">Giảm trừ khi tính thuế</label>') +
      (other
        ? ""
        : field(
            "elimit",
            "Định mức tiền mẫu (đ)",
            "",
            `type="number" min="0" step="1" placeholder="Chưa đặt"`,
          ) +
          `<label class="check full"><input type="checkbox" id="eover">Cho vượt định mức</label>`) +
      (income
        ? '<div id="partial" class="full grid" hidden>' +
          sel(
            "eside",
            "Chỉ nhập một phần",
            ["Phần miễn thuế", "Phần chịu thuế"],
            "Phần miễn thuế",
          ) +
          field(
            "epart",
            "Số tiền phần đã chọn",
            "",
            'type="number" min="0" step="1"',
          ) +
          "</div>"
        : "");
  }
  function matches() {
    const e = $("formula"),
      last =
        e.value
          .slice(0, e.selectionStart)
          .match(/[A-Za-zĐđ_][A-Za-zĐđ_0-9]*$/)?.[0] || "";
    selectedHint = -1;
    const opts = last
      ? s.rows
          .filter((r) => fold(r.id + " " + r.name).includes(fold(last)))
          .slice(0, 4)
      : ["NHOM_C", "NHOM_D", "SO_CONG_CHUAN", "PHU_CAP"].map(pick);
    $("match").innerHTML = opts
      .map((r) =>
        B(
          E(r.name) + (last ? " · " + E(r.id) : ""),
          "insert:" + r.id,
          "secondary",
        ),
      )
      .join("");
  }
  function tryFormula() {
    const f = $("formula").value.trim(),
      id = $("eid").value.trim(),
      out = $("calcResult");
    try {
      if (!f)
        throw Error("Chưa có công thức. Có thể lưu nháp để bổ sung nguồn sau.");
      const unit = $("eunit")?.value || active.unit;
      if (unit === "Ngày" || unit === "Chữ")
        throw Error("Bản thử phép tính chỉ dùng cho kiểu số.");
      const a = compute(id, f);
      let amount = a.value,
        more = "";
      if (unit === "Tiền tệ" && $("elimit")?.value && !$("eover").checked) {
        const cap = $("elimit").value;
        if (!/^\d+$/.test(cap))
          throw Error("Định mức phải là số nguyên không âm.");
        if (amount > BigInt(cap)) {
          more = "Trước giới hạn " + fmt(amount) + " · ";
          amount = BigInt(cap);
        }
      }
      if ($("etax")?.value === "Miễn một phần") {
        if (
          !/^\d+$/.test($("epart").value) ||
          BigInt($("epart").value) > amount
        )
          throw Error("Nhập đúng một phần từ 0 đến giá trị sau định mức.");
        more +=
          "Phần còn lại " + fmt(amount - BigInt($("epart").value)) + " · ";
      }
      const scale = unit === "Phần trăm" ? 100n : 1n,
        v = a.num * scale,
        abs = v < 0n ? -v : v,
        rounded = (abs * 200n + a.den) / (2n * a.den);
      const result =
        unit === "Tiền tệ"
          ? fmt(amount)
          : `${v < 0n ? "-" : ""}${rounded / 100n},${String(rounded % 100n).padStart(2, "0")}${unit === "Phần trăm" ? "%" : ""}`;
      out.innerHTML = info(
        `<b>${more}Kết quả thử ${result}</b>${a.inputs.map((k) => E(k) + (Object.hasOwn(sampleValues, k) ? " = " + sampleValues[k].toLocaleString("vi-VN") : "")).join(" · ") || "Không tham chiếu mã khác"}`,
        "green",
      );
      return true;
    } catch (e) {
      out.innerHTML = info(E(e.message), "amber");
      return false;
    }
  }
  function savePart(again = false) {
    const id = $("eid").value.trim(),
      name = $("ename").value.trim(),
      f = $("formula").value.trim();
    if (!name || !id) return error("Cần nhập cả tên và mã thành phần.");
    if (!/^[A-ZĐ_][A-ZĐ0-9_]*$/.test(id))
      return error("Mã mới bắt đầu bằng chữ hoặc _, dùng A–Z, Đ, số và _.");
    if (
      active.edit !== id &&
      (pick(id) ||
        seed.available.some((x) => x.id === id) ||
        s.bin.some((x) => x.id === id))
    )
      return error("Đã có mã này trong công ty, thư viện hoặc thùng rác.");
    if ($("elimit")?.value && !/^\d+$/.test($("elimit").value))
      return error("Nhập định mức nguyên không âm.");
    if (active.edit && uses(id).length && $("eunit").value !== pick(id).unit)
      return error("Cần thay thế tham chiếu trước khi đổi kiểu.");
    if (f && !tryFormula())
      return error("Kiểm tra công thức trước khi lưu nháp.");
    if ($("etax")?.value === "Miễn một phần" && !f)
      return error("Cần giá trị để đối chiếu phần còn lại.");
    const tax =
      $("etax")?.value ||
      ($("eoffset")?.checked ? "Đề nghị giảm trừ" : "Chưa xác định");
    const rec = {
      id,
      name,
      f,
      type: $("etype").value,
      nature: $("enat").value,
      unit: $("eunit").value,
      scope: $("escope").value,
      source: active.edit ? pick(id).source : "Tự thêm",
      tax,
      date: $("edate").value,
      draft: true,
      settings: {
        nameEn: $("een").value,
        description: $("edes").value,
        display: $("edisplay").value,
        limit: $("elimit")?.value,
        over: $("eover")?.checked,
        side: $("eside")?.value,
        partial: $("epart")?.value,
      },
    };
    if (active.edit) Object.assign(pick(active.edit), rec);
    else s.rows.unshift(rec);
    closeDialog(true);
    clearFilters();
    s.q = id;
    s.lastId = id;
    render("Đã lưu bản nháp trong phiên thử. Kỳ lương giữ nguyên.");
    if (again) openEditor();
  }
  function clearFilters() {
    Object.assign(s, {
      selected: [],
      filters: {},
      filter: 0,
      status: "Đang theo dõi",
      q: "",
      type: "Tất cả loại",
      page: 0,
    });
  }

  let selectedHint = -1,
    whenYes = null,
    lastArea = "";
  const cols = {
    info: "Thành phần / mã",
    nature: "Tính chất",
    type: "Loại / nguồn",
    state: "Kiểm tra",
    scope: "Đơn vị",
    formula: "Công thức",
    tax: "Thuế",
    date: "Hiệu lực",
    display: "Hiển thị trên phiếu",
  };
  function decision(title, text, yes, ok = "Xác nhận", needReason = false) {
    const d = $("decision");
    whenYes = yes;
    d.innerHTML = `<div class="stack"><h2 id="questionTitle">${E(title)}</h2><p>${E(text)}</p>${needReason ? '<label>Lý do trả lại *<textarea id="why" rows="3" maxlength="180" placeholder="Nêu nguồn và khoản cần kiểm tra"></textarea></label><small id="whyErr" role="alert"></small>' : ""}<div class="flex end">${B("Quay lại", "backDecision")}${B(ok, "yes", "primary")}</div></div>`;
    d.showModal();
    if (needReason) $("why").focus();
  }
  function setDisplay() {
    const d = s.display;
    container.classList.toggle("compact-mode", d.density === "Thu gọn");
    container.classList.toggle("calm", d.motion === "Giảm chuyển động");
    container.dataset.scene = s.area;
  }
  function editDraft(id) {
    const r = pick(id);
    if (!r?.draft || s.role !== 0) return;
    openEditor();
    active = { ...r, edit: r.id };
    $("dialogtitle").textContent = "Sửa bản nháp";
    const cfg = r.settings || {};
    const fill = (k, x) => {
      if ($(k) && x != null) $(k).value = x;
    };
    fill("ename", r.name);
    fill("eid", r.id);
    $("eid").readOnly = true;
    $("eid").dataset.custom = 1;
    fill("etype", r.type);
    fill("escope", r.scope);
    fill("enat", r.nature);
    conditional();
    fill("eunit", r.unit);
    fill("formula", r.f);
    fill("edes", cfg.description);
    fill("een", cfg.nameEn);
    fill("edisplay", cfg.display);
    fill("edate", r.date);
    fill("elimit", cfg.limit);
    fill("epart", cfg.partial);
    fill("eside", cfg.side);
    if ($("eover")) $("eover").checked = !!cfg.over;
    if ($("eoffset")) $("eoffset").checked = r.tax === "Đề nghị giảm trừ";
    if ($("etax")) {
      fill("etax", r.tax);
      $("partial").hidden = r.tax !== "Miễn một phần";
    }
    if (r.source === "Mặc định")
      for (let k of ["etype", "enat", "eoffset", "eunit"])
        if ($(k)) $(k).disabled = true;
    matches();
    $("ename").focus();
  }
  function filtered() {
    const m = s.filters,
      query = fold(s.q.trim());
    return s.rows
      .filter(
        (x) =>
          (!s.filter ||
            [true, issues(x), x.f, x.source === "Tự thêm"][s.filter]) &&
          (s.status === "Mọi trạng thái" ||
            (x.off ? "Ngừng theo dõi" : "Đang theo dõi") === s.status) &&
          (s.type === "Tất cả loại" || x.type === s.type) &&
          (!m.nature || m.nature === x.nature) &&
          (!m.source || m.source === x.source) &&
          (!m.unit || m.unit === x.unit) &&
          (!m.scope || (x.scope || "Toàn công ty") === m.scope) &&
          (!m.draft || x.draft) &&
          fold([x.name, x.id, x.f, x.settings?.nameEn].join(" ")).includes(
            query,
          ),
      )
      .sort(
        s.priority
          ? (x, y) =>
              (rank(x) < 0 ? 999 : rank(x)) - (rank(y) < 0 ? 999 : rank(y))
          : (x, y) => x.name.localeCompare(y.name, "vi"),
      );
  }
  function cell(x, k) {
    const text = {
      info: x.name,
      nature: x.nature,
      type: x.type,
      state:
        issues(x)?.[0] ||
        (x.draft
          ? "Bản nháp"
          : self(x)
            ? "Hàm hệ thống"
            : x.f
              ? "Công thức"
              : "Theo nguồn"),
      scope: x.scope || "Toàn công ty",
      formula: x.f || "—",
      date: x.date || "Chưa đặt",
      tax: x.tax || "Chưa xác minh",
      display: x.settings?.display || "Chưa xác minh",
    };
    return text[k];
  }
  function list() {
    const a = filtered(),
      count = a.length,
      max = Math.max(0, Math.ceil(count / s.size) - 1);
    s.page = Math.min(s.page, max);
    const page = a.slice(s.page * s.size, (s.page + 1) * s.size);
    s.selected = s.selected.filter((id) => a.some((x) => x.id === id));
    const selected = s.selected;
    const n = page.filter((x) => selected.includes(x.id)).length;
    const renderCell = (x, k) =>
      k === "info"
        ? `${B(E(x.name), "part:" + x.id, "rowname")}<small class="mono">${E(x.id)}</small>`
        : k === "state"
          ? tag(cell(x, k), issues(x) ? "amber" : x.draft ? "blue" : "green") +
            (x.off ? "<small>Đã ngừng</small>" : "")
          : k === "nature"
            ? `<b>${E(x.nature)}</b><small>${E(x.unit)}</small>`
            : k === "type"
              ? `${E(x.type)}<small>${E(x.source)}</small>`
              : k === "formula"
                ? `<code>${E(cell(x, k))}</code>`
                : E(cell(x, k));
    const body = page
      .map(
        (x) =>
          `<tr data-id="${x.id}" class="${selected.includes(x.id) ? "chosen " : ""}${s.lastId === x.id ? "recent" : ""}"><td class="tick"><input type="checkbox" data-check="${x.id}" aria-label="Chọn ${E(x.name)}" ${selected.includes(x.id) ? "checked" : ""}></td>${s.columns.map((k) => `<td class="cell-${k}" data-label="${E(cols[k])}">${renderCell(x, k)}</td>`).join("")}<td class="right">${B("Xem " + ic("right", 14), "part:" + x.id, "link")}</td></tr>`,
      )
      .join("");
    const marked = selected.length;
    const status = marked
      ? `<b>Đã chọn ${marked}</b>${B("Bỏ chọn", "unselect", "link")}${B("Ngừng theo dõi", "bulkOff")}${B("Xóa nháp", "bulkDel", "danger")}${B("Xuất đã chọn", "export")}`
      : `<span aria-live="polite">${count} kết quả · ${s.priority ? "Ưu tiên mục cần rà" : "Tên từ A đến Z"}</span>${s.filter || s.type !== "Tất cả loại" || s.q || s.status !== "Đang theo dõi" || Object.values(s.filters).some(Boolean) ? B("Bỏ lọc", "clear", "link") : ""}`;
    $("results").innerHTML =
      `<div class="flex selbar ${marked ? "marked" : ""}">${status}<span class="push"></span>${s.bin.length ? B("Thùng rác · " + s.bin.length, "bin", "link") : ""}<select id="size" aria-label="Số dòng mỗi trang">${op(["10 dòng", "20 dòng", "50 dòng"], s.size + " dòng")}</select></div>` +
      (count
        ? `<div class="tablezone"><table class="table catalog" style="--cols:${s.columns.length}"><thead><tr><th class="tick"><input id="allRows" type="checkbox" aria-label="Chọn trang hiện tại" ${n === page.length ? "checked" : ""}></th>${s.columns.map((k) => `<th class="cell-${k}">${cols[k]}</th>`).join("")}<th>Chi tiết</th></tr></thead><tbody>${body}</tbody></table></div><div class="row pager"><small>${s.page * s.size + 1}–${Math.min(count, (s.page + 1) * s.size)} trong ${count}</small><div class="flex">${B("Đầu", "pg:0", "", !s.page)}${B(ic("back") + " Trước", "pg:" + (s.page - 1), "", !s.page)}${B("Sau " + ic("right"), "pg:" + (s.page + 1), "", s.page === max)}${B("Cuối", "pg:" + max, "", s.page === max)}</div></div>`
        : `<div class="blank"><h3>Không tìm thấy thành phần</h3>${B("Xóa bộ lọc", "clear", "secondary")}</div>`);
    if ($("allRows")) $("allRows").indeterminate = !!n && n < page.length;
  }
  function panel(kind) {
    const m = s.filters;
    if (kind === "columns") {
      const order = [
        ...s.columns,
        ...Object.keys(cols).filter((k) => !s.columns.includes(k)),
      ];
      popup(
        "Tùy chỉnh cột",
        `<p>Chọn thông tin cần xem. Dùng mũi tên để đổi thứ tự cột.</p><div id="order">${order.map((k) => `<div class="listrow" data-key="${k}"><label class="check grow"><input type="checkbox" value="${k}" ${k === "info" ? "disabled" : ""} ${s.columns.includes(k) ? "checked" : ""}>${cols[k]}</label>${k === "info" ? tag("Cố định") : B("↑", "colUp:" + k) + B("↓", "colDown:" + k)}</div>`).join("")}</div>`,
        B("Mặc định", "colDefault") + B("Lưu bố cục", "colSave", "primary"),
      );
    } else {
      const criteria = (k, label, opts) =>
        sel("f" + k, label, ["Tất cả", ...opts], m[k] || "Tất cả");
      popup(
        "Bộ lọc nâng cao",
        criteria("scope", "Đơn vị áp dụng", [
          "Toàn công ty",
          "Kinh doanh",
          "Kỹ thuật",
          "Kho",
        ]) +
          criteria("nature", "Tính chất", ["Thu nhập", "Khấu trừ", "Khác"]) +
          criteria("source", "Nguồn tạo", ["Mặc định", "Tự thêm"]) +
          criteria("unit", "Kiểu giá trị", [
            "Số",
            "Tiền tệ",
            "Phần trăm",
            "Chữ",
            "Ngày",
          ]) +
          `<label class="check"><input type="checkbox" id="fdraft" ${m.draft ? "checked" : ""}>Chỉ xem bản nháp</label>`,
        B("Bỏ lọc", "clearAll") + B("Áp dụng", "filterSave", "primary"),
      );
    }
    $("popup").className = "drawer";
  }
  function bulk(kind, ids) {
    const del = kind === "bulkDel",
      restore = kind === "on",
      items = ids.map(pick).filter(Boolean);
    const ready = items.filter((r) =>
      del ? r.draft && !blocked(r) : restore ? r.off : !r.off && !blocked(r),
    );
    const refused = items.filter((r) => !ready.includes(r));
    decision(
      del
        ? "Chuyển bản nháp vào thùng rác?"
        : restore
          ? "Theo dõi lại thành phần?"
          : "Ngừng theo dõi thành phần?",
      `Có thể xử lý ${ready.length}/${items.length} mục. ${ready
        .slice(0, 3)
        .map((x) => x.name)
        .join(
          " · ",
        )}${refused.length ? " Giữ nguyên " + refused.length + " mục mặc định, còn phụ thuộc, cần rà hoặc không đúng trạng thái." : ""}`,
      () => {
        for (const r of ready) {
          if (del) {
            s.bin.unshift(r);
            s.rows = s.rows.filter((x) => x.id !== r.id);
          } else r.off = !restore;
        }
        closeDialog(true);
        s.selected = [];
        s.lastId = "";
        render(
          "Đã xử lý " +
            ready.length +
            " mục. Giữ nguyên " +
            refused.length +
            " mục.",
          false,
        );
      },
      del ? "Xóa nháp" : "Xác nhận",
    );
    if (!ready.length)
      $("decision").querySelector('[data-act="yes"]').disabled = true;
  }
  function bin() {
    popup(
      "Thùng rác bản nháp",
      s.bin
        .map((x) => row(E(x.name), E(x.id), B("Khôi phục", "recover:" + x.id)))
        .join("") || info("Chưa có bản nháp đã xóa."),
      B("Đóng", "close"),
    );
  }
  function download(name, lines) {
    const esc = (v) => {
      const t = String(v ?? "");
      return (
        '"' +
        (/^\s*[-=+@\t\r]/.test(t) ? "'" : "") +
        t.replaceAll('"', '""') +
        '"'
      );
    };
    const blob = new Blob(
      ["\ufeff" + lines.map((l) => l.map(esc).join(";")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function editFields() {
    const k = $("formula");
    if (!k) return;
    const hints = Array.from($("match").querySelectorAll("button"));
    hints.forEach((b, i) =>
      b.classList.toggle("chosenHint", i === selectedHint),
    );
  }
  listen("keydown", (e) => {
    if ($("decision").open) return;
    if (e.target.id === "formula") {
      const hints = Array.from($("match").querySelectorAll("button"));
      if (!hints.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        selectedHint =
          (selectedHint + (e.key === "ArrowDown" ? 1 : -1) + hints.length) %
          hints.length;
        editFields();
      }
      if ((e.key === "Enter" || e.key === "Tab") && selectedHint >= 0) {
        e.preventDefault();
        hints[selectedHint]?.click();
      }
      if (e.key === "Escape") {
        e.preventDefault();
        $("match").innerHTML = "";
        selectedHint = -1;
      }
    }
    if (
      e.key === "/" &&
      !$("popup").open &&
      $("search") &&
      !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
    ) {
      e.preventDefault();
      $("search").focus();
    }
  });
  listen("change", (e) => {
    const t = e.target,
      k = t.id;
    if (k === "size") {
      s.size = parseInt(t.value);
      s.page = 0;
      list();
      return;
    }
    if (k === "allRows" || t.dataset.check) {
      const bag = new Set(s.selected),
        codes =
          k === "allRows"
            ? Array.from(
                root.querySelectorAll("[data-check]"),
                (x) => x.dataset.check,
              )
            : [t.dataset.check];
      for (const id of codes) {
        if (t.checked) bag.add(id);
        else bag.delete(id);
      }
      s.selected = [...bag];
      list();
      const next =
        k === "allRows"
          ? $("allRows")
          : root.querySelector(`[data-check="${t.dataset.check}"]`);
      next?.focus({ preventScroll: true });
    }
  });
  listen("click", (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (tr && !e.target.closest("button,input,label,td.tick"))
      part(tr.dataset.id);
  });

  const schema = ["Chứng từ", "Mã nhân viên", "Kỳ", "Mã khoản", "Số tiền"];
  const sampleFile = [
    schema,
    ["EX-12", "NV-M01", "12/2026", "CONG_THU_NHAP_KHAC", "50000"],
    ["EX-13", "NV-M01", "12/2026", "TONG_THU_NHAP_KHAC", "20000"],
  ];
  let draftBatch = null;
  function batch(step = 1) {
    if (s.stage || s.role !== 0) return;
    const progress = `<div class="rail">${["Chọn dữ liệu", "Ghép cột", "Kiểm lỗi", "Ghi nhận"].map((v, i) => `<span class="${step === i + 1 ? "now" : ""}">${i + 1} · ${v}</span>`).join("")}</div>`;
    const show = (body, bar) =>
      popup("Nhập thu nhập khác · Kỳ 12", progress + body, bar);
    if (step === 1) {
      draftBatch = null;
      show(
        `<p>Chỉ thử bằng dữ liệu mẫu. Tệp được đọc ngay trên máy, tối đa 100 dòng. Có thể dán trực tiếp vùng bảng sao chép từ Excel.</p><label>Chọn CSV hoặc TSV mẫu<input id="fileImport" type="file" accept=".csv,.tsv,.txt"></label><label>Hoặc dán bảng có tiêu đề<textarea rows="6" id="rawImport" maxlength="64000">${E(sampleFile.map((r) => r.join("\t")).join("\n"))}</textarea></label>${info("Sẵn hai dòng để thử. Một dòng đang chọn nhầm tổng phụ. Nếu đã nhập EX-12, hệ thống sẽ bỏ qua bản trùng.")}`,
        B("Tải mẫu CSV", "sampleFile") + B("Tiếp tục", "batch:2", "primary"),
      );
      const target = $("rawImport");
      $("fileImport").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        target.value = "";
        if (f.size > 64000)
          return error("Tệp lớn hơn 64 KB. Chọn tệp mẫu nhỏ hơn.");
        try {
          target.value = await f.text();
        } catch {
          error("Không đọc được tệp.");
        }
      };
    } else if (step === 2) {
      try {
        draftBatch = readGrid($("rawImport").value);
      } catch (err) {
        return error(err.message);
      }
      show(
        `<p>${draftBatch.rows.length} dòng · Chọn cột nguồn cho mỗi trường bắt buộc.</p><div class="grid">${schema.map((name, i) => sel("map" + i, name, ["—", ...draftBatch.headers], draftBatch.headers.find((t) => fold(t) === fold(name)) || "—")).join("")}</div>`,
        B("Chọn lại", "batch:1") + B("Kiểm tra", "batch:3", "primary"),
      );
    } else if (step === 3) {
      const order = schema.map((_, i) =>
        draftBatch.headers.indexOf($("map" + i).value),
      );
      if (order.includes(-1) || new Set(order).size !== 5)
        return error("Mỗi trường cần một cột riêng.");
      draftBatch.items = draftBatch.rows.map((r) =>
        Object.fromEntries(
          ["ref", "person", "month", "code", "amount"].map((name, i) => [
            name,
            r[order[i]],
          ]),
        ),
      );
      checkBatch();
    } else if (step === 4) {
      const report = reconcile(draftBatch.items, s.lots),
        ok = report.filter((x) => x.state === "ok"),
        bad = report.filter((x) => x.state === "error"),
        sum = ok.reduce((n, x) => n + x.amount, 0);
      if (!ok.length) return error("Không có dòng hợp lệ mới.");
      show(
        `${info("Kỳ 12/2026 · NV-M01 · Cộng thu nhập khác", "blue")}${row("Dòng sẽ ghi", "Chỉ ghi khoản hợp lệ", String(ok.length))}${row("Dòng lỗi", "Chưa ghi · Cần sửa riêng", String(bad.length))}${row("Đã có", "Bỏ qua", String(report.length - ok.length - bad.length))}${row("Tổng bổ sung", "Trong phiên thử", fmt(sum))}${bad.length ? '<label class="check"><input type="checkbox" id="skipInvalid">Tôi sẽ xử lý riêng các dòng lỗi</label>' : ""}`,
        B("Về kiểm tra", "batchBack") +
          B("Xác nhận nhập", "commitBatch", "primary"),
      );
    }
  }
  function checkBatch() {
    const report = reconcile(draftBatch.items, s.lots),
      valid = report.filter((x) => x.state === "ok").length;
    popup(
      "3 · Kiểm tra từng dòng",
      `<div class="row">${tag(valid + " hợp lệ", "green")}${tag(report.filter((x) => x.state === "error").length + " lỗi", "amber")}${tag(report.filter((x) => x.state === "duplicate").length + " đã có")}</div>` +
        report
          .map(
            (x, i) =>
              `<section class="subtle stack"><b>Dòng ${x.line} · ${E(x.ref)} · ${E(x.person)}</b><small>${E(x.month)} · ${E(x.code)} · ${E(x.amount)} đ</small>${info(E(x.message), x.state === "ok" ? "green" : x.state === "duplicate" ? "gray" : "amber")}${x.state === "error" ? `<details><summary>Chỉnh tại dòng</summary><div class="grid">${["ref", "person", "month", "code", "amount"].map((k, j) => (k === "code" ? sel(k + i, schema[j], ["Chọn mã", "CONG_THU_NHAP_KHAC"], x.code) : field(k + i, schema[j], x[k]))).join("")}</div>${B("Cập nhật và kiểm lại", "fixRow:" + i, "secondary")}</details>` : ""}</section>`,
          )
          .join(""),
      B(
        "Tải lỗi CSV",
        "errorFile",
        "",
        !report.some((x) => x.state === "error"),
      ) + B("Xem trước khi ghi", "batch:4", "primary", !valid),
    );
  }
  function recordBatch(items) {
    const result = reconcile(items, s.lots),
      ok = result.filter((x) => x.state === "ok");
    if (!ok.length) return tell("Đã có chứng từ trong kỳ. Bỏ qua bản trùng.");
    const bad = result.filter((x) => x.state === "error");
    if (bad.length && !$("skipInvalid")?.checked)
      return error("Xác nhận xử lý riêng dòng lỗi hoặc quay lại để sửa.");
    s.lots.push(...ok);
    s.imported = true;
    s.extra = s.lots.reduce((v, x) => v + x.amount, 0);
    s.hold = bad.map((x) => x.line);
    closeDialog(true);
    draftBatch = null;
    track(
      "Đã nhập " +
        ok.length +
        " dòng hợp lệ · " +
        bad.length +
        " dòng tách riêng.",
    );
  }
  function ledger() {
    const kpi = reconcilePoints([
      { origin: "WF-01", id: "WF-01", points: 18, approved: true },
      { origin: "WF-01", id: "WF-01-R1", points: 18, approved: true },
      {
        origin: "WF-01",
        id: "WF-01-PS",
        extra: true,
        points: 2,
        approved: true,
      },
      {
        origin: "WF-01",
        id: "WF-01-PS2",
        extra: true,
        points: 3,
        approved: false,
      },
    ]);
    popup(
      "Nguồn điểm và hoa hồng",
      `<div class="row"><h3>Workflow · NV-M01</h3>${tag(kpi.points + " điểm", "green")}</div>${kpi.trace.map((x) => row(E(x.id), x.reason, tag((x.added ? "+ " + x.points : "0") + " điểm", x.added ? "green" : "gray"))).join("")}${info("Làm lại giữ nguyên điểm gốc. Chỉ cộng việc phát sinh đã duyệt. Mức tiền hiệu suất ấn định trong ví dụ, chưa quy đổi điểm thành tiền.")}<h3>Đơn DH-M04 · Nhóm D</h3>${row("Giao đủ, doanh số đã duyệt", "Cơ sở trước VAT, tỷ lệ chia 100%", shown(10000000))}${row("Tỷ lệ tham chiếu 2,4%", "Số minh họa trong kỳ", shown(240000))}${row("Kết quả đối soát", !s.receipt ? "Chờ xác minh" : s.canEarn ? "Thu đủ · Đưa vào kỳ" : "Thu một phần · Treo riêng", s.receipt ? shown(s.canEarn ? 240000 : 0) : "—")}`,
      B("Đóng", "close") +
        B(s.hide ? "Hiện số mẫu" : "Che số", "ledgerMask", "secondary"),
    );
    $("popup").className = "drawer";
  }

  function displayControls() {
    return `<div class="subtle stack compact"><div class="row"><h3>Trải nghiệm hiển thị</h3>${tag("Áp dụng trong phiên", "green")}</div><div class="grid3">${sel("density", "Mật độ bảng", ["Vừa", "Thu gọn"], s.display.density)}${sel("motion", "Hiệu ứng", ["Theo thiết bị", "Giảm chuyển động"], s.display.motion)}<label class="check"><input type="checkbox" id="zeroLines" ${s.display.zero ? "checked" : ""}>Ẩn dòng chi tiết bằng 0 trên phiếu</label></div><div class="row"><small>Giữ nguyên tổng và số thực lĩnh. Trình duyệt có thể yêu cầu giảm chuyển động.</small>${B("Lưu hiển thị", "saveDisplay", "primary")}</div></div>`;
  }
  function featureAction(a, v, i) {
    if (a === "backDecision") {
      $("decision").close();
      return;
    }
    if (a === "yes" && $("decision").open) {
      const why = $("why")?.value.trim();
      if ($("why") && !why) {
        $("whyErr").textContent = "Vui lòng ghi lý do trả lại.";
        $("why").focus();
        return;
      }
      const fn = whenYes;
      whenYes = null;
      $("decision").close();
      fn?.(why);
      return;
    }
    if (a === "saveDisplay" && s.role === 0) {
      s.display = {
        density: $("density").value,
        motion: $("motion").value,
        zero: $("zeroLines").checked,
      };
      render("Đã áp dụng thiết lập hiển thị cho phiên này.", false);
      return;
    }
    if (a === "ledger" && s.role < 2) return ledger();
    if (a === "ledgerMask" && s.role < 2) {
      s.hide = !s.hide;
      render("", false);
      return ledger();
    }
    if (a === "reset")
      return decision(
        "Đặt lại phiên thử?",
        "Xóa nháp, giải trình và lịch sử mẫu trong phiên. Tệp gốc vẫn được giữ nguyên.",
        () => {
          s = initial();
          render("Đã đặt lại bản thử.");
        },
        "Đặt lại",
      );
    if (s.role !== 0) return;
    if (a === "edit") return editDraft(v);
    if (a === "saveNew") return savePart(true);
    if (a === "unselect") {
      s.selected = [];
      return list();
    }
    if (a === "columns" || a === "filterPanel") return panel(a);
    if (a === "clearAll") {
      clearFilters();
      closeDialog(true);
      return render("", false);
    }
    if (a === "filterSave") {
      const m = { draft: $("fdraft").checked };
      for (const k of ["scope", "nature", "source", "unit"])
        m[k] = $("f" + k).selectedIndex ? $("f" + k).value : "";
      s.filters = m;
      s.page = 0;
      s.selected = [];
      closeDialog(true);
      return list();
    }
    if (a === "colUp" || a === "colDown") {
      const el = root.querySelector(`[data-key="${v}"]`);
      if (a === "colUp" && el.previousElementSibling?.dataset.key !== "info")
        el.previousElementSibling?.before(el);
      if (a === "colDown") el.nextElementSibling?.after(el);
      dirty = true;
      return;
    }
    if (a === "colSave" || a === "colDefault") {
      s.columns =
        a === "colSave"
          ? Array.from(
              root.querySelectorAll("#order input:checked"),
              (el) => el.value,
            )
          : ["info", "nature", "type", "state"];
      closeDialog(true);
      list();
      return;
    }
    if (a === "export") {
      const entries = filtered().filter(
        (r) => !s.selected.length || s.selected.includes(r.id),
      );
      if (!entries.length) return tell("Không có dòng để xuất.");
      return decision(
        "Xuất danh mục CSV?",
        `${entries.length} dòng định nghĩa mẫu, gồm mã và các cột đang hiển thị. Không xuất số tiền của nhân viên.`,
        () => {
          download("VinaKIN-danh-muc.csv", [
            ["Mã", ...s.columns.map((k) => cols[k])],
            ...entries.map((r) => [r.id, ...s.columns.map((k) => cell(r, k))]),
          ]);
          tell("Đã tạo tệp danh mục mẫu.");
        },
        "Xuất CSV",
      );
    }
    if (a === "bulkOff" || a === "bulkDel") return bulk(a, s.selected);
    if (a === "delete") return bulk("bulkDel", [v]);
    if (a === "pause") return bulk(pick(v).off ? "on" : "bulkOff", [v]);
    if (a === "bin") return bin();
    if (a === "recover") {
      const removed = s.bin.find((x) => x.id === v);
      if (!removed || pick(v)) return error("Mã đã tồn tại.");
      s.bin = s.bin.filter((x) => x.id !== v);
      s.rows.unshift(removed);
      clearFilters();
      s.q = v;
      closeDialog(true);
      render("Đã khôi phục bản nháp.");
      return;
    }
    if (a === "amend" && s.stage >= 3) {
      if (s.amend)
        return popup(
          "Đề nghị điều chỉnh",
          info(E(s.amend)) + info("Nháp riêng · Kỳ gốc không đổi.", "green"),
          B("Đóng", "close"),
        );
      popup(
        "Đề nghị điều chỉnh kỳ đã khóa",
        `${info("Kỳ 12/2026 · NV-M01. Đề nghị tách riêng, chưa tính hoặc chi bù.")}${sel(
          "lineToFix",
          "Chọn dòng cần kiểm tra",
          seed.slip.map((x) => x.order + " · " + x.label),
          "",
        )}<label>Lý do<textarea id="fixReason" rows="3" maxlength="280"></textarea></label>`,
        B("Hủy", "close") + B("Lưu đề nghị", "saveAmend", "primary"),
      );
      return;
    }
    if (a === "saveAmend" && s.stage >= 3) {
      if (!$("fixReason").value.trim()) return error("Vui lòng nhập lý do.");
      s.amend = $("lineToFix").value + " · " + $("fixReason").value.trim();
      closeDialog(true);
      track("Đã lập nháp điều chỉnh. Kỳ gốc giữ nguyên.");
      return;
    }
    if (s.stage) return;
    if (a === "batch") return batch(i);
    if (a === "sampleFile") return download("VinaKIN-mau.csv", sampleFile);
    if (a === "errorFile") {
      const bad = reconcile(draftBatch.items, s.lots).filter(
        (x) => x.state === "error",
      );
      return download("VinaKIN-dong-loi.csv", [
        [...schema, "Lỗi"],
        ...bad.map((x) => [
          x.ref,
          x.person,
          x.month,
          x.code,
          x.amount,
          x.message,
        ]),
      ]);
    }
    if (a === "fixRow") {
      for (const k of ["ref", "person", "month", "code", "amount"])
        draftBatch.items[i][k] = $(k + i).value.trim();
      checkBatch();
      return;
    }
    if (a === "batchBack") return checkBatch();
    if (a === "commitBatch" && draftBatch) return recordBatch(draftBatch.items);
    if (a === "import") {
      if (!s.imported && $("imap").value !== "CONG_THU_NHAP_KHAC")
        return tell(
          "Chọn CONG_THU_NHAP_KHAC. Tổng phụ không nhận khoản chi tiết.",
        );
      return recordBatch([
        {
          ref: "EX-12",
          person: "NV-M01",
          month: "12/2026",
          code: "CONG_THU_NHAP_KHAC",
          amount: 50000,
        },
      ]);
    }
  }
  listen("dragover", (e) => {
    const t = e.target.closest("[data-dr]");
    root.querySelectorAll(".landing").forEach((el) => {
      if (el !== t) el.classList.remove("landing");
    });
    if (t && drag !== null) t.classList.add("landing");
  });
  listen("dragend", () =>
    root
      .querySelectorAll(".landing")
      .forEach((el) => el.classList.remove("landing")),
  );

  function yearSummary() {
    const pays = [
      { month: 11, gross: 10000000, net: 9400000 },
      ...(s.stage === 4
        ? [{ month: 12, gross: s.locked.gross, net: s.locked.pay }]
        : []),
    ];
    const amount = pays.reduce((acc, x) => acc + x.net, 0),
      max = Math.max(...pays.map((x) => x.net));
    return `<div class="stack"><div class="row"><h2>Năm 2026</h2>${tag(pays.length + " phiếu đã phát hành", "blue")}</div>
 <p class="note">Chỉ tính những tháng đã phát hành trong phiên. Thực lĩnh là số phải trả trên phiếu.</p>
 <div class="grid">${row("Tổng thực lĩnh", "Các kỳ đã có", shown(amount))}${row("Bảo hiểm", "Phần nhân viên đóng", shown(pays.length * 500000))}</div>
 ${pays
   .reverse()
   .map(
     (x) =>
       `<section class="subtle stack compact"><div class="row"><h3>Tháng ${x.month}</h3>${s.selectedPeriod === x.month ? tag("Đang xem", "green") : B("Mở phiếu", "choosePeriod:" + x.month, "secondary")}</div><div class="row">Thực lĩnh<b>${shown(x.net)}</b></div>${s.hide ? "" : `<div class="bar"><div style="width:${Math.round((x.net / max) * 100)}%"></div></div>`}<small>Sau thuế và bảo hiểm · ${shown(x.gross - 500000)}</small><small>Bảo hiểm · ${shown(500000)} &nbsp; Thuế · ${shown(0)}</small></section>`,
   )
   .join("")}</div>`;
  }
  function matchPanel() {
    if (s.role > 1 || s.stage < 3) return;
    const amount = s.locked.pay,
      mode = s.bankMode || 0;
    const recs = [
      [["BN-01", amount]],
      [["BN-01", amount - 100000]],
      [
        ["BN-01", amount],
        ["BN-01", amount],
      ],
      [
        ["BN-01", amount - 100000],
        ["BN-02", 100000],
      ],
    ][mode];
    const book = new Map(recs),
      paid = [...book.values()].reduce((v, x) => v + x, 0),
      dup = book.size !== recs.length,
      left = amount - paid;
    popup(
      "Đối soát chi trả mẫu",
      `${info("Chỉ so sánh biên nhận mô phỏng. Không phát lệnh chi hay đánh dấu đã trả.")}<div class="row"><b>NV-M01 · Kỳ 12/2026</b>${B(s.hide ? "Hiện số" : "Che số", "showBank", "secondary")}</div>${sel("bankMode", "Tình huống đối soát", ["Đủ một lần", "Mới trả một phần", "Trùng biên nhận", "Đủ sau hai đợt"], ["Đủ một lần", "Mới trả một phần", "Trùng biên nhận", "Đủ sau hai đợt"][mode])}<div>${row("Phải chi", "Bản khóa " + s.locked.rev, shown(amount))}${row("Phiếu cá nhân", s.stage === 4 ? "Đã phát hành" : "Chưa phát hành", s.stage === 4 ? shown(s.locked.pay) : "—")}${recs.map(([id, n], i) => row(id, dup && i ? "Trùng mã · bỏ qua" : "Biên nhận mẫu", shown(n))).join("")}${row("Tổng đã ghi nhận", "Theo biên nhận duy nhất", shown(paid))}${row("Còn phải trả", "Số phải chi trừ tổng ghi nhận", shown(left))}</div>${info(dup ? "Có mã biên nhận trùng. Đã loại bản trùng và cần rà soát." : left ? "Còn chênh lệch. Kiểm tra đợt chi tiếp theo." : "Đã khớp số tiền trong tình huống mẫu.", dup || left ? "amber" : "green")}`,
      B("Đóng", "close"),
    );
    $("popup").className = "drawer";
  }
  function focusSource(k) {
    if (s.role !== 0) return;
    jump("source");
    const el = $(k === "4" ? "imap" : "proof");
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.focus({ preventScroll: true });
    el.closest(".card")?.classList.add("attention");
  }

  const sources = [
    ["Chấm công", "26 công đã khóa · CC-12"],
    ["Hiệu suất", "Workflow · 1 lần ghi điểm gốc, không nhân lại khi sửa"],
    ["Doanh số và hoa hồng", "Đơn hàng · Kế toán đối chiếu tiền về"],
    ["Sản phẩm", "Không áp dụng cho nhân viên mẫu"],
    ["Thu nhập khác", "Khoản bổ sung đã đối chiếu"],
    ["Khấu trừ khác", "Chỉ khoản đã xác minh · Không tự phạt đi trễ"],
    ["Tạm ứng", "Sổ tạm ứng · chỉ trừ một lần"],
  ];
  const phase = [
    "Lập bảng",
    "Chờ duyệt",
    "Đã duyệt",
    "Đã khóa",
    "Đã phát phiếu",
  ];
  const remaining = () => Number(!s.imported) + Number(!s.receipt);
  function scenario(eligible, advance) {
    return calculateExample(eligible, advance, s.imported ? s.extra : 50000);
  }
  const base = () => scenario(s.canEarn, s.advance).gross;
  const net = () => scenario(s.canEarn, s.advance).pay;
  function compare() {
    const cover = [
      [true, 0],
      [true, 300000],
      [false, 0],
      [false, 300000],
    ];
    return (
      '<div class="card stack"><div class="row"><h2>Điều gì làm thay đổi thực lĩnh?</h2>' +
      tag("4 tình huống mẫu", "blue") +
      '</div><small>Đối chiếu theo hai điều kiện. Khoản chờ thu đủ vẫn được theo dõi riêng. Thuế giả định bằng 0, các khoản khác giữ nguyên.</small><div class="grid">' +
      cover
        .map(([ok, a]) => {
          const x = scenario(ok, a),
            sel = s.canEarn === ok && s.advance === a,
            delta = x.pay - net();
          return (
            '<section class="subtle stack compact" style="border:1px solid ' +
            (sel ? "#3976c5" : "#e7edf5") +
            '"><div class="row"><h3>' +
            (ok ? "Đã thu đủ" : "Thu một phần") +
            " · " +
            (a ? "Có ứng" : "Không ứng") +
            "</h3>" +
            (sel
              ? tag(remaining() ? "Đang dự tính" : "Đang chọn", "blue")
              : "") +
            '</div><b style="font-size:1.3em">' +
            shown(x.pay) +
            "</b><small>" +
            (sel
              ? "Kịch bản đang xem"
              : "So với phương án đang xem " +
                (delta > 0 && !s.hide ? "+" : "") +
                shown(delta)) +
            "</small><div>" +
            row(
              "Hoa hồng Nhóm D",
              ok ? "Đủ điều kiện" : "Chờ đủ điều kiện",
              shown(ok ? 240000 : 0),
            ) +
            row(
              "Trước khi trừ ứng",
              "Sau bảo hiểm và khoản khác",
              shown(x.beforeAdvance),
            ) +
            row("Tạm ứng", "Trừ đúng một lần", shown(-a)) +
            "</div></section>"
          );
        })
        .join("") +
      "</div></div>"
    );
  }
  const status = () =>
    [
      "Kế toán đang lập",
      "Đợi Giám đốc duyệt",
      "Đã duyệt",
      "Đã khóa",
      "Đã phát hành mẫu",
    ][s.stage];
  function period() {
    const next = [
      ["Trình Giám đốc", "submit"],
      ["Duyệt bản mẫu", "approve"],
      ["Khóa kỳ mẫu", "lock"],
      ["Mở phát hành", "go:release"],
      ["Mở phiếu của tôi", "go:mine"],
    ][s.stage];
    const roleNeeded = [0, 1, 1, 0, s.role][s.stage],
      privateMode = s.role === 1;
    return `<div class="stack"><div class="hero periodhero"><div class="row"><div class="periodintro"><div class="ring" style="--pct:${((7 - remaining()) * 100) / 7}%"><span>${7 - remaining()}<small>/7</small></span></div><div><div class="eyebrow">Tháng 12 · 2026</div><h2>${remaining() ? "Còn " + remaining() + " việc trước khi trình" : status()}</h2><small>Kinh doanh · 01 nhân viên mẫu · Bản tính ${s.revisionNo}</small></div></div>${remaining() ? (privateMode ? B("Xem vai Kế toán", "role:0", "gold") : B("Xem việc cần làm", "go:source", "gold")) : s.role !== roleNeeded ? B("Chuyển vai " + roles[roleNeeded], "role:" + roleNeeded, "gold") : B(next[0], next[1], "gold")}</div></div>${s.reason && !s.stage ? info("<b>Giám đốc yêu cầu kiểm tra lại</b>" + E(s.reason), "amber") : ""}<div class="step">${phase.map((t, i) => `<span class="${i === s.stage ? "active" : i < s.stage ? "past" : ""}">${i < s.stage ? "✓ " : i + 1 + ". "}${t}</span>`).join("")}</div>
 <div class="split"><div class="card"><div class="row"><h2>Đối chiếu 7 nguồn</h2>${tag(7 - remaining() + "/7 nguồn đã rà", remaining() ? "amber" : "green")}</div>${[
   4, 2, 0, 1, 3, 5, 6,
 ]
   .map((i) => {
     const [t, d] = sources[i];
     let missing = (i === 4 && !s.imported) || (i === 2 && !s.receipt);
     return row(
       '<span class="sourceDot ' + (missing ? "need" : "") + '"></span>' + t,
       i === 4
         ? "Lô bổ sung · " +
             (s.imported ? s.lots.length + " khoản đã ghi" : "Thiếu mã khoản")
         : i === 2
           ? s.receipt
             ? s.canEarn
               ? "Đã đủ điều kiện"
               : "Chờ trả kỳ sau"
             : "Chưa đối chiếu khoản Nhóm D"
           : i === 6
             ? "Đối chiếu với sổ tạm ứng"
             : i === 5
               ? "Không tự quy thời gian thành tiền phạt"
               : d,
       missing
         ? privateMode
           ? tag("Chờ Kế toán", "amber")
           : B("Xử lý →", "focusSource:" + i, "link")
         : tag(
             i === 3 ? "Không áp dụng" : "Đã kiểm",
             i === 3 ? "gray" : "green",
           ),
     );
   })
   .join("")}</div>
 <div class="stack"><div class="card stack"><div class="row"><h2>Số dự kiến trả</h2>${B(ic("eye") + (s.hide ? "Hiện" : "Che"), "mask", "link")}</div><b class="money">${shown(net())}</b><small>${s.advance ? "Có tạm ứng" : "Không tạm ứng"} · ${remaining() ? "Dự tính sau khi khớp đủ nguồn" : "Đã đối chiếu dữ liệu mẫu"}</small>${nav("check", "Giải thích số tiền →", "secondary")}${s.stage >= 3 ? B("Đối soát chi trả", "bank", "primary") : ""}</div>
 <div class="card stack"><div class="row"><h2>Lịch sử kỳ</h2>${B("Truy nguồn", "ledger", "link")}</div>${info("Bảng công CC-12 đã khóa. Phát hành phiếu, hạch toán và chi trả được theo dõi riêng.", "blue")}<div>${
   s.changed
     .slice()
     .reverse()
     .map((t) => row(E(t), "Thao tác mẫu"))
     .join("") || '<p class="note">Chưa có thao tác trong phiên.</p>'
 }</div>${s.stage === 1 && s.role === 1 ? B("Trả lại kèm lý do", "return", "danger") : ""}${s.stage >= 3 ? info("Kỳ đã khóa. Nếu phát sinh chênh lệch, mở đề nghị điều chỉnh riêng.", "green") + (s.role === 0 ? B(s.amend ? "Xem đề nghị điều chỉnh" : "Lập đề nghị điều chỉnh", "amend", "secondary") : "") : ""}</div></div></div></div>`;
  }
  function inputs() {
    const hr = s.role === 2;
    return `<div class="stack"><div class="row"><h2>Tháng 12/2026 · Kinh doanh</h2>${tag("Dữ liệu minh họa", "blue")}</div><div class="grid"><div class="card stack"><div class="row"><h2>01 · Nhập khoản bổ sung</h2>${s.imported ? tag("Đã nhập", "green") : tag("Thiếu mã", "amber")}</div>
 ${hr ? info("Chỉ Kế toán ghép cột và ghi khoản tiền. Nhân sự có thể xem tiến độ.") : s.imported ? `<div>${s.lots.map((r) => row(E(r.ref), E(r.code), fmt(r.amount))).join("")}</div>${info("Đã ghi " + s.lots.length + " khoản. " + (s.hold.length ? "Đã tách riêng dòng lỗi " + s.hold.join(", ") : "Lô đã được đối soát."), "green")}${!s.stage && s.lots.some((r) => r.ref === "EX-12") ? B("Thử nhập lại EX-12", "import", "link") : ""}` : `<p class="note">Lô EX-12 thiếu mã khoản. Chọn dòng chi tiết cho thu nhập của nhân viên.</p><div class="subtle">${row("NV-M01 · Tháng 12", "Dòng 2 · Excel mẫu", tag("50.000 đ", "blue"))}${sel("imap", "Ghép vào thành phần", ["Chọn mã", "CONG_THU_NHAP_KHAC", "TONG_THU_NHAP_KHAC"], "Chọn mã")}</div>${B("Ghi lô EX-12", "import", "primary")}`}
 ${!hr && !s.stage ? B("Nhập CSV hoặc dán từ Excel", "batch:1", "secondary") : ""}</div>
 <div class="card stack"><div class="row"><h2>02 · Điều kiện hoa hồng</h2>${tag(s.receipt ? "Đã đối chiếu" : "Chờ Kế toán", s.receipt ? "green" : "amber")}</div>
 ${
   hr
     ? info("Kế toán đối chiếu khoản thu. Nhân sự không được xác nhận thay.")
     : `<div class="subtle">${row("Đơn DH-M04", "Đã giao đủ · Đã duyệt doanh số", tag("Nhóm D", "blue"))}${row("Cơ sở trước VAT", "Ví dụ một người hưởng 100%", "<b>10.000.000 đ</b>")}${row("Hoa hồng minh họa", "Tỷ lệ mẫu · 2,4%", "<b>240.000 đ</b>")}</div>
 ${sel("proof", "Biên nhận đối chiếu mẫu", ["Kế toán đã xác nhận thu đủ", "Đã thu một phần"], s.canEarn ? "Kế toán đã xác nhận thu đủ" : "Đã thu một phần")}${B("Ghi kết quả đối chiếu", "proof", "primary", s.stage > 0)}
 ${s.receipt ? info(s.canEarn ? "Đã đưa vào kỳ mẫu này." : "Giữ khoản 240.000 đ ở hàng chờ, không chi trong kỳ.", "green") : ""}`
 }</div></div>
 <div class="card stack"><div class="row"><h2>Nguồn còn lại</h2>${hr ? "" : B("Kiểm tra điểm & hoa hồng", "ledger", "secondary")}</div>${sources
   .filter((_, i) => ![2, 4].includes(i))
   .map(([name, desc]) =>
     row(
       name,
       desc,
       name === "Sản phẩm" ? tag("Không áp dụng") : tag("Đã kiểm", "green"),
     ),
   )
   .join(
     "",
   )}</div><div class="row">${hr ? B("Mở góc nhìn Kế toán", "role:0", "secondary") : nav("period", "← Kỳ lương")}${hr ? "" : nav("check", "So sánh thực lĩnh →", "primary")}</div></div>`;
  }
  function check() {
    return `<div class="stack"><div class="hero"><div class="row"><div><div class="eyebrow">NV-M01 · Kỳ tháng 12/2026</div><b class="money">${shown(net())}</b><small>${remaining() ? "Ước tính khi khớp đủ nguồn" : "Thực lĩnh dự kiến"} · Chưa xác nhận chi trả</small></div>${B(ic("eye") + (s.hide ? "Hiện số tiền" : "Che số tiền"), "mask", "gold")}</div></div>
 <div class="split"><div class="card stack golden"><div class="row"><h2>Cách tính thực lĩnh</h2>${s.role === 0 ? B("Đối chiếu 31 dòng", "mapping", "secondary") : ""}</div><div>
 ${[
   ["Tổng thu nhập", "Lương và hiệu suất  +  hoa hồng  +  khoản khác", base()],
   ["Bảo hiểm nhân viên", "Một lần duy nhất, đã gộp các khoản mẫu", -500000],
   ["Thuế TNCN", "Giá trị 0 từ ví dụ, chưa chạy biểu thuế", 0],
   ["Sau thuế và bảo hiểm", "Trước các khoản khác", base() - 500000],
   ["Khoản khác đã xác minh", "Không bao gồm đi trễ hoặc tạm ứng", -100000],
   ["Lương kỳ này", "Khớp trước khi trừ tạm ứng", base() - 600000],
   ["Tạm ứng", "Lấy từ sổ ứng theo mã lần ứng", -s.advance],
   ["Thực lĩnh", "Số đối chiếu với phiếu và lệnh chi", net()],
 ]
   .map(([t, d, n], i) =>
     row(
       t,
       d,
       `<b class="${i === 7 ? "positive" : n < 0 ? "negative" : ""}">${shown(n)}</b>`,
     ),
   )
   .join("")}
 </div>${info("Tổng từ dữ liệu mẫu đã tách số liệu thử khỏi chính sách thật. Chưa áp dụng công thức thuế, bảo hiểm hay chính sách VinaKIN.", "gray")}</div>
 <div class="stack"><div class="card stack"><h2>Thử có và không tạm ứng</h2><div class="tabs">${B("Không tạm ứng", "advance:0", !s.advance ? "on" : "", s.role !== 0 || s.stage > 0)}${B("Có tạm ứng", "advance:300000", s.advance ? "on" : "", s.role !== 0 || s.stage > 0)}</div>
 ${info(s.advance ? "Nếu dòng 31 chỉ trừ thuế sau các khoản giảm trừ, phiếu sẽ cao hơn bảng chi " + shown(s.advance) + ". Mẫu đề xuất dùng cùng nguồn THUC_LINH cho cả hai." : "Không có tạm ứng, hai cách tính cho cùng kết quả. Cần thử kỳ có tạm ứng để phát hiện sai lệch.", s.advance ? "amber" : "green")}
 ${s.role === 0 && s.stage === 0 ? nav("source", "Thử đổi trạng thái thu tiền →", "secondary") : "<small>Chỉ Kế toán ở bản nháp mới thay đổi được dữ liệu thử.</small>"}</div>
 <div class="card stack"><h2>Nguy cơ bỏ sót hoa hồng</h2><p>Hai khoản Nhóm C và Nhóm D được gắn “Khác” trong danh mục. Nếu mẫu chỉ cộng các dòng “Thu nhập”, số có thể bị bỏ qua là <b>${shown(s.canEarn ? 480000 : 240000)}</b>.</p><small>Ví dụ mỗi nhãn có 10 triệu đồng trước VAT, tỷ lệ 2,4% trên bản mẫu. Nhóm D chỉ vào kỳ nếu đủ điều kiện.</small>${nav("period", "Về kỳ lương →", "primary")}</div></div></div>${compare()}</div>`;
  }
  function templates() {
    const t = [
      "Công chuẩn cố định",
      "Theo lịch từng tháng",
      "Công cố định + thang bậc",
      "Công theo tháng + thang bậc",
      "Công cố định + làm thêm, phụ cấp",
      "Công theo tháng + làm thêm, phụ cấp",
    ];
    return `<div class="stack"><div class="grid3">${t.map((v, i) => B(`<div class="flex">${ic(i === s.template ? "tick" : "doc")}<b>${i + 1}. ${v}</b></div><small>${i === s.template ? "Đang xem thử" : "Xem cấu trúc"}</small>`, "template:" + i, "tile " + (s.template === i ? "onbtn" : ""))).join("")}</div><div class="split"><div class="card stack"><h2>${t[s.template]}</h2>${info((s.template % 2 ? "Công chuẩn lấy từ lịch đã khóa." : "Công chuẩn lấy từ tham số hiệu lực của đơn vị.") + (s.template < 2 ? " Không tự cộng đồng thời hai cách tính công." : s.template < 4 ? " Đối chiếu bậc và ngày hiệu lực." : " Cần thời gian làm thêm đã duyệt và phụ cấp hợp lệ."))}<p class="note">Kéo thả hoặc dùng nút để đổi thứ tự hiển thị. Thứ tự tính theo phụ thuộc mã.</p>
 <div id="positions">${s.order.map((o, i) => `<div class="listrow" draggable="true" data-dr="${i}"><span class="drag">⠿</span><div class="grow"><b>${o}</b><small>${o === "Tạm ứng" ? "Chỉ trừ ở thực lĩnh" : "Dòng tổng hợp"}</small></div>${B("↑", "up:" + i, "", !i)}${B("↓", "down:" + i, "", i === 4)}</div>`).join("")}</div></div>
 <div class="card stack"><h2>Kiểm tra phạm vi</h2>${sel("scope", "Nhân viên mẫu", ["NV-M01 · Có ngoại lệ", "NV-M02 · Theo vị trí", "NV-M03 · Theo bộ phận"], "NV-M01 · Có ngoại lệ")}<div id="direction">${info("Ưu tiên quy tắc riêng NV-M01. Giữ liên kết quy tắc vị trí và bộ phận để giải thích.", "green")}</div><p class="note">Thứ tự hiện có của hiệu suất là cá nhân → chức danh → bộ phận. Đề xuất báo xung đột khi hai bản cùng mức hiệu lực, chặn tự chọn bản đầu.</p>${nav("parts", "Kiểm tra thành phần →", "secondary")}</div></div></div>`;
  }

  function slipNumbers() {
    const current = s.stage === 4 && s.selectedPeriod === 12,
      adv = current ? s.advance : 0,
      example = current ? s.locked : calculateExample(true, 0),
      inc = example.gross,
      netVal = example.pay;
    const vals = [
      "NV-M01",
      "Nhân viên mẫu 01",
      "Nhân viên kinh doanh",
      50000000,
      10000000,
      10000000,
      10000000,
      10000000,
      40000000,
      "80%",
      8000000,
      600000,
      400000,
      500000,
      "26 ngày",
      "26 ngày",
      "20 điểm",
      180000,
      130000,
      240000,
      current && !s.canEarn ? 0 : 240000,
      100000,
      60000,
      current ? s.extra : 50000,
      100000,
      0,
      inc,
      600000,
      inc - 600000,
      0,
      netVal,
    ];
    return {
      current,
      period: current ? "12/2026" : "11/2026",
      vals,
      inc,
      adv,
      netVal,
    };
  }
  function mine() {
    const { current, period, vals, inc, adv, netVal } = slipNumbers(),
      difference = current ? netVal - 9400000 : 0;
    const group = {
      1: "Hồ sơ",
      4: "Doanh số và chỉ tiêu",
      11: "Lương và công",
      18: "Hoa hồng và khoản cộng",
      25: "Khoản trừ",
      27: "Tổng hợp",
    };
    const statusText = s.confirm
      ? "Đã xác nhận"
      : s.inquiry
        ? s.note
          ? "Đã trả lời · Chờ xác nhận"
          : "Đang khiếu nại"
        : "Chưa xác nhận";
    const label = () =>
      tag(statusText, s.confirm ? "green" : s.inquiry ? "amber" : "blue");
    const items = seed.slip
      .map((z, i) => {
        const n = z.order,
          t = vals[i],
          amt =
            typeof t === "number"
              ? shown(t)
              : n > 3 && s.hide
                ? "••••••"
                : E(t);
        const extra =
          {
            9: "Bốn nhãn hàng. Cơ sở hoa hồng cần kiểm trước VAT và tình trạng thu.",
            10: "Doanh số chia chỉ tiêu cùng đơn vị, chưa tính nếu chỉ tiêu bằng 0.",
            24: "Các dòng thu nhập khác đã đối soát, không tính lại tổng phụ.",
            14: "Gộp BHXH, BHYT và BHTN của nhân viên. Dữ liệu giả định.",
            16: "Lấy từ bảng công đã khóa.",
            17: "18 điểm gốc + 2 điểm phát sinh đã duyệt. Làm lại không nhân đôi.",
            26: "Chỉ lưu tên nguồn cũ để đối chiếu. Không tự phạt.",
            27: "Tổng cơ bản mẫu cộng các dòng 18–24. Chưa xác nhận quy tắc thực tế.",
            28: "Không trừ lại bảo hiểm hoặc tạm ứng. Chỉ là tổng phụ.",
            29: "Số trung gian của mẫu, không dùng thay thu nhập tính thuế.",
            30: "Thuế bằng 0 trong ví dụ, chưa áp dụng chính sách.",
            31: "Cùng nguồn thực lĩnh với bảng chi. Trừ tạm ứng đúng một lần.",
          }[n] ||
          (n >= 18 && n <= 21
            ? "Tỷ lệ trong ví dụ. Khoản chưa đủ điều kiện được giữ để theo dõi."
            : n < 4
              ? "Hồ sơ nhân sự mẫu."
              : "Số liệu minh họa trong bản chụp kỳ.");
        if (s.display.zero && t === 0 && ![27, 28, 29, 30, 31].includes(n))
          return "";
        return `${group[n] ? `<div class="slipgroup">${group[n]}</div>` : ""}${n === 31 && adv ? info("Trừ tạm ứng " + shown(adv) + " sau dòng 30. Giữ đủ 31 dòng gốc.", "blue") : ""}<div class="slipline"><details><summary class="title">${n}. ${E(z.label)}</summary><small>${extra}</small>${!s.confirm ? B("Hỏi về dòng này", "ask:" + n, "link") : ""}</details><span class="amount ${n === 31 ? "positive" : ""}">${amt}</span></div>`;
      })
      .join("");
    return `<div class="stack">${periodTabs()}<div class="hero"><div class="row"><div><div class="eyebrow">NV-M01 · Tháng ${period} · Phiếu 1</div><small>Thực lĩnh theo phiếu</small><b class="money">${shown(netVal)}</b>${label()}</div>${B(ic("eye") + (s.hide ? "Hiện số" : "Che số"), "mask", "gold")}</div></div><div class="split">
 <div class="card stack">${tabs(["Tóm tắt", s.display.zero ? "Chi tiết" : "Đủ 31 dòng", "So kỳ trước", "Cả năm"], s.sliptab, "sliptab")}
 ${s.sliptab === 3 ? yearSummary() : s.sliptab === 0 ? `<div>${row("Tổng thu nhập", "Các khoản được cộng một lần", shown(inc))}${row("Bảo hiểm nhân viên", "Tổng các phần nhân viên đóng", shown(-500000))}${row("Thuế thu nhập cá nhân", "Giá trị ví dụ", shown(0))}${row("Sau thuế và bảo hiểm", "Trước khấu trừ khác", shown(inc - 500000))}${row("Các khoản khác", "Minh họa khoản đã xử lý", shown(-100000))}${row("Tạm ứng", "Tách khỏi tổng khấu trừ", shown(-adv))}${row("Thực lĩnh", "Đối chiếu với bảng lương", `<b class="paid">${shown(netVal)}</b>`)}</div>${B("Xem cách tính từng dòng →", "sliptab:1", "secondary")}` : s.sliptab === 1 ? `<p class="note">Chọn một dòng để xem giải thích hoặc gửi yêu cầu. Công thức nội bộ được ẩn trong góc nhìn nhân viên.</p><div>${items}</div>` : current ? `<h2>Tháng 12 so với tháng 11/2026</h2>${row("Kỳ trước", "Tháng 11/2026", shown(9400000))}${row("Khoản bổ sung", "Chênh lệch so với lô tháng 11", shown(s.extra - 50000))}${row("Thay đổi hoa hồng", "Nhóm D theo tình trạng thu tiền", shown(s.canEarn ? 0 : -240000))}${row("Tạm ứng kỳ này", "Giảm số còn phải trả", shown(-adv))}${row("Chênh lệch thực lĩnh", "Tổng chênh lệch các khoản", shown(difference))}` : info("Chưa có phiếu tháng 10 để so sánh. Khi tháng 12 được phát hành, hãy mở tháng 12 để so với tháng 11.", "gray")}</div>
 <div class="card stack pinned"><div class="row"><h2>Phản hồi của tôi</h2>${label()}</div>${s.inquiry ? info(E(s.inquiry), "amber") : ""}${s.note ? info("Nhân sự trả lời · " + E(s.note), "green") : ""}${s.confirm ? info("Bạn đã xác nhận bản 1 trong phiên thử. Việc xác nhận không phải biên nhận chuyển khoản.", "green") : `<small>Đối chiếu số tiền và chọn đúng khoản cần hỏi. Đây là mô phỏng phản hồi riêng tư.</small>${B("Xác nhận phiếu", "confirmSlip", "primary", !!s.inquiry && !s.note)}${B("Khiếu nại theo dòng", "ask:31", "danger", !!s.inquiry && !s.note)}`}
 ${s.inquiry && !s.note ? B("Đổi góc nhìn sang Nhân sự", "role:2", "secondary") : ""}<small>Điều chỉnh sau khóa lập kỳ riêng và lưu phiên bản. Bản chụp cũ không thay đổi.</small></div></div></div>`;
  }
  function release() {
    const released = s.stage === 4,
      locked = s.stage >= 3;
    return `<div class="stack"><div class="split"><div class="card stack"><div class="row"><h2>Phiếu tháng 12/2026</h2>${tag(status(), locked ? "green" : "amber")}</div>
 ${!locked ? info("Chưa có kỳ tháng 12 đã khóa. Vẫn có thể rà mẫu thông báo và xử lý yêu cầu của kỳ trước.", "amber") : info("Kỳ tháng 12 đã khóa. Một người nhận mẫu, một bản chụp riêng.", "green")}
 ${row("NV-M01", "Địa chỉ công ty đã kiểm tra · dữ liệu giả", tag(released ? "1 biên nhận mẫu" : "Chưa phát hành", released ? "green" : "gray"))}
 ${B(released ? "Thử phát lại cùng bản" : "Phát hành 1 phiếu mẫu", "publish", "primary", !locked)}${released ? B("Xem như nhân viên →", "role:3", "secondary") : s.role === 0 ? nav("period", "Về kỳ lương →") : B("Chuyển góc nhìn Kế toán", "role:0", "link")}
 <small>Không có gửi thật. Trạng thái nhà cung cấp, mở phiếu, xác nhận và chi trả cần được theo dõi độc lập.</small></div>
 <div class="card stack"><h2>Xem trước email nội bộ</h2><div class="quote"><b>[VinaKIN] Phiếu lương tháng 12/2026</b><p>Chào bạn,</p><p>Phiếu lương của bạn đã sẵn sàng. Hãy đăng nhập cổng nhân viên để kiểm tra và xác nhận. Nếu thấy sai, chọn dòng cần hỏi ngay trên phiếu.</p><p class="hint">Xem phiếu lương →</p><p><small>Tài liệu riêng tư. Vui lòng không chuyển tiếp thư này.</small></p></div><small>Không số tiền, không đính kèm. Tách hoàn toàn khỏi Chiến dịch Email và danh bạ khách hàng.</small></div></div>
 <div class="card stack">${periodTabs()}<div class="row"><h2>Yêu cầu của nhân viên</h2>${tag(s.inquiry ? (s.note ? "Đã phản hồi" : "Chờ xử lý") : "Không có yêu cầu", s.inquiry ? "amber" : "gray")}</div>
 ${s.inquiry ? `${info("Phiếu " + slipNumbers().period + " · " + E(s.inquiry), "amber")}${s.note ? info("Nhân sự · " + E(s.note), "green") : s.role === 2 ? `<label>Giải thích cho nhân viên<textarea rows="3" id="reply" maxlength="360" placeholder="Nhập phản hồi minh họa"></textarea></label>${B("Ghi phản hồi mẫu", "answer", "primary")}` : B("Đổi góc nhìn Nhân sự", "role:2", "secondary")}` : '<p class="note">Chọn góc nhìn Nhân viên để tạo một khiếu nại theo dòng. Sau đó quay về Nhân sự để trả lời.</p>'}
 ${s.inquiry ? B("Mở góc nhìn nhân viên", "role:3", "link") : ""}</div></div>`;
  }

  function periodTabs() {
    if (s.stage !== 4) return "";
    let pending = s.archive[s.selectedPeriod === 12 ? 11 : 12];
    return (
      '<div class="tabs">' +
      [12, 11]
        .map((n) =>
          B(
            "Tháng " +
              n +
              "/2026" +
              (n !== s.selectedPeriod && pending?.inquiry && !pending.note
                ? " · Chờ phản hồi"
                : ""),
            "choosePeriod:" + n,
            s.selectedPeriod === n ? "on" : "",
          ),
        )
        .join("") +
      "</div>"
    );
  }
  function selectPeriod(n) {
    if (n === s.selectedPeriod) return;
    s.archive[s.selectedPeriod] = {
      inquiry: s.inquiry,
      note: s.note,
      confirm: s.confirm,
    };
    Object.assign(
      s,
      s.archive[n] || { inquiry: "", note: "", confirm: false },
      { selectedPeriod: n, hide: true, sliptab: 0 },
    );
  }
  const settings = [
    [
      "Thông số mặc định",
      [
        "Mức lương",
        "Kỳ lương",
        "Thang bậc",
        "Thuế TNCN",
        "Bảo hiểm và công đoàn",
        "Phụ cấp",
        "Khấu trừ",
      ],
      [
        "Gắn vùng, đơn vị và lịch sử mức áp dụng. Chưa xác minh thì không tính.",
        "Một hoặc nhiều kỳ mỗi tháng. Khóa theo công ty, tháng, kỳ và phạm vi.",
        "Chọn chức danh hoặc vị trí, có lịch sử chuyển bậc.",
        "Biểu thuế và quy đổi NET có ngày hiệu lực. Kiểm tra ranh giới và căn cứ trước khi áp dụng.",
        "Tách từng quỹ, đối tượng, lương đóng, mức trần và phần doanh nghiệp. Không gộp một tỷ lệ cố định.",
        "Phạm vi, ngày áp dụng, định mức, nguồn và phần chịu thuế.",
        "Phân loại theo bản chất và căn cứ. Không tự tạo khoản phạt.",
      ],
    ],
    [
      "Biểu mẫu",
      ["Email", "In phiếu", "Phiếu trên ứng dụng", "Chi trả", "Xuất dữ liệu"],
      [
        "Chỉ gửi liên kết yêu cầu đăng nhập, tách khỏi email tiếp thị.",
        "Đặt quyền tải và in. Mặc định chưa mở ở bản thử.",
        "Giữ 31 dòng, bổ sung giải thích tạm ứng, làm thêm và làm đêm nếu phát sinh.",
        "Phân quyền lập, duyệt và so khớp biên nhận. Không tự chuyển tiền.",
        "Phân quyền theo mẫu và trường. Xem trước đúng dữ liệu được phép.",
      ],
    ],
    [
      "Tùy chỉnh",
      ["Định dạng số", "Làm tròn", "Hiển thị dòng", "Nhắc việc"],
      [
        "Tách giá trị lưu khỏi cách hiển thị tiền đồng và phần trăm.",
        "Cấu hình theo phiên bản. Làm tròn từng khoản rồi cộng.",
        "Ưu tiên tên, cách tính và trạng thái. Mở chi tiết theo nhu cầu.",
        "Giao việc cho đúng người, không đưa số tiền hoặc thông tin riêng tư vào thông báo.",
      ],
    ],
    [
      "Vai trò",
      ["Ma trận quyền"],
      [
        "Tách quyền xem, tra cứu số tiền, sửa, trình, duyệt, khóa, phát hành và xuất. Người lập không tự duyệt.",
      ],
    ],
    [
      "Người dùng",
      ["Phạm vi đơn vị"],
      [
        "Theo đơn vị, nhiệm vụ và ngày hiệu lực. Thu hồi quyền cũ khi điều chuyển. Nhân viên chỉ mở phiếu của mình.",
      ],
    ],
    [
      "Kết nối",
      ["Ứng dụng", "API"],
      [
        "Đối chiếu Nhân sự, Chấm công, CRM, Workflow và AMIS Kế toán. Chỉ gửi đề nghị hạch toán sau khóa.",
        "Cấu hình tại Trung tâm đấu nối. Tách kết nối thử và thật, không hiện khóa trên trình duyệt.",
      ],
    ],
    [
      "Hệ thống",
      ["Email theo đơn vị", "Người phụ trách", "Bảo mật", "Nhật ký"],
      [
        "Chọn danh tính gửi đã xác thực, giới hạn gửi và công tắc dừng.",
        "Phân công người tiếp nhận thắc mắc và người thay thế theo đơn vị.",
        "Xác thực lại theo phương thức đăng nhập. Mặc định không cho xác nhận hộ.",
        "Ghi mã tham chiếu, thao tác, thời gian và phiên bản. Không ghi số tiền hoặc nội dung khiếu nại.",
      ],
    ],
    [
      "Thùng rác",
      ["Mẫu lương", "Bảng nháp"],
      [
        "Khôi phục sau khi rà trùng ngày và phạm vi.",
        "Chỉ xử lý nháp chưa phát sinh. Bảng đã khóa và phiếu đã phát hành không xóa.",
      ],
    ],
  ];
  function config() {
    const [, tab, hint] = settings[s.category];
    return `<section class="card stack"><div class="row"><h2>${s.settingLink ? "Thiết lập tổng → Tiền lương" : "Thiết lập riêng · Tiền lương"}</h2>${B(s.settingLink ? "Về ứng dụng" : "Mở qua Thiết lập tổng", "settingLink", "secondary")}</div>
 ${s.role === 0 ? displayControls() : ""}<div class="pair"><div class="sidemenu">${settings.map(([n], i) => B(n, "category:" + i, i === s.category ? "onbtn" : "")).join("")}</div><div class="stack">${tabs(tab, s.tab, "tab")}<div class="subtle stack"><div class="row"><h2>${tab[s.tab]}</h2>${tag("Đề xuất · Chưa áp dụng", "amber")}</div><p>${hint[s.tab]}</p>${row("Phạm vi", "Công ty → đơn vị → ngoại lệ được phép")}${row("Định danh chung", `payroll / ${s.category + 1} / ${s.tab + 1}`)}${row("Trước khi áp dụng", "Xem khác biệt, đếm đúng bản ghi bị tác động, trình người có quyền và lưu ngày hiệu lực.")}</div>${info("Hai lối vào dùng chung một mục. Bản thử chỉ mô tả kiểm soát, không thay đổi quyền, quy tắc tiền hoặc kết nối thật.", "blue")}${s.category === 1 && s.role !== 1 ? nav("release", "Xem mẫu thông báo phiếu →", "secondary") : ""}</div></div></section>`;
  }

  const findings = [
    [
      "Thiếu hoa hồng khi cộng theo tính chất",
      "Nhóm C và Nhóm D đang ghi Khác. Hai đơn đủ điều kiện 10 triệu đồng mỗi nhãn có thể làm lệch 480.000 đ trong ví dụ 2,4%.",
      "Gán rõ khoản cộng, khoản trừ, đầu vào và tổng phụ. Kiểm trước VAT, thu đủ và phần chia.",
      "check",
    ],
    [
      "Bảng chi và phiếu không khớp",
      "Mẫu 31 dòng chưa thể hiện tạm ứng trong phép trừ cuối.",
      "Một nguồn THUC_LINH. Giữ 31 dòng và thêm giải thích giữa lương kỳ này và tiền trả.",
      "mine",
    ],
    [
      "Nhầm nguồn với đơn vị tính",
      "Chỉ tiêu dạng chữ. Tỷ lệ hoàn thành và điểm hiệu suất đang là tiền.",
      "Chặn dùng sai kiểu, hiển thị ví dụ và xác nhận ánh xạ trước chuyển đổi.",
      "parts",
    ],
    [
      "Cộng hai lần cùng một khoản",
      "Tổng lương cơ bản và các dòng nguồn cùng xuất hiện. Kéo đổi thứ tự có thể làm người dùng hiểu sai.",
      "Khóa vai trò dòng tổng. Chỉ cộng những khoản chi tiết được chọn.",
      "templates",
    ],
    [
      "Kế toán phải dò từng bảng",
      "Tích đủ nguồn không phát hiện thiếu mã hoặc ghi nhận doanh số khi chưa thu đủ.",
      "Hiện hàng chờ theo người chịu trách nhiệm, mở đúng dòng và sửa ở nguồn.",
      "source",
    ],
    [
      "Sao chép công thức dễ sai",
      "15 mã tự tham chiếu cần phân biệt với vòng lặp thật.",
      "Chỉ cho phép mã hệ thống đã đăng ký. Báo mã thiếu, mẫu số 0, vòng lặp và kết quả trước lưu.",
      "parts",
    ],
    [
      "Chốt lương và phát phiếu cùng lúc",
      "Một thao tác sai có thể đưa bản chưa kiểm tới nhân viên.",
      "Tách duyệt, khóa, phát hành, chi trả và đối chiếu AMIS.",
      "period",
    ],
    [
      "Bảo mật phiếu lương",
      "Gửi số tiền qua thư hoặc cho người khác xác nhận hộ có thể làm lộ thông tin và khó đối soát.",
      "Thông báo chứa liên kết. Xác thực lại và kiểm chủ phiếu tại máy chủ. Không dùng kênh Marketing.",
      "release",
    ],
    [
      "Thông số cũ tác động kỳ đã khóa",
      "Đổi biểu thuế, tỷ lệ, phòng ban hoặc ca có thể làm sai lịch sử.",
      "Mỗi kỳ có bản chụp nguồn, tham số và phiên bản. Sai sau khóa phải lập kỳ điều chỉnh.",
      "settings",
    ],
    [
      "Dùng nhầm mã kỷ luật",
      "Khoản phạt hoặc giảm trừ cũ chưa chứng minh được căn cứ.",
      "Cách ly dữ liệu cũ. Không quy đổi lỗi thành tiền phạt. Yêu cầu giải trình và thẩm định trước áp dụng.",
      "parts",
    ],
  ];
  function audit() {
    return `<div class="stack">${info("10 tình huống dễ vướng khi vận hành. Các số tiền dưới đây chỉ minh họa rủi ro, không phải kết quả của kỳ thật.")}<div class="grid">${findings.map(([t, problem, solution, k], i) => `<div class="card stack compact"><div class="flex">${tag(String(i + 1).padStart(2, "0"), i < 4 ? "amber" : "blue")}<h3 class="grow">${E(t)}</h3></div><p>${E(problem)}</p>${info(E(solution), "green")}${visible().some((x) => x[0] === k) ? nav(k, "Xem " + menu.find((x) => x[0] === k)[2].toLowerCase() + " →", "link") : ""}</div>`).join("")}</div></div>`;
  }
  function render(note = "", scroll = true) {
    const links = visible(),
      a = s.area;
    onRole(s.role);
    setDisplay();
    const change = lastArea !== a;
    lastArea = a;
    $("role").innerHTML = op(
      roles,
      s.role < roles.length ? roles[s.role] : roles[0],
    );
    $("nav").innerHTML = links
      .map(
        ([k, icon, label], i) =>
          `${i === 0 ? '<div class="eyebrow">Không gian lương</div>' : k === "mine" ? '<div class="eyebrow">Cá nhân</div>' : k === "settings" ? '<div class="eyebrow">Quản trị</div>' : ""}<button data-act="go:${k}" class="${k === a ? "sel" : ""}" ${k === a ? 'aria-current="page"' : ""}>${ic(icon)}${label}</button>`,
      )
      .join("");
    $("navmobile").innerHTML = links
      .map(
        ([k, , label]) =>
          `<option value="${k}" ${a === k ? "selected" : ""}>${label}</option>`,
      )
      .join("");
    $("title").innerHTML =
      `<div class="top"><div><small>VinaKIN &nbsp;/&nbsp; ${s.role === 3 ? "Cá nhân" : "Bảng lương"} &nbsp;/&nbsp; ${roles[s.role]} mẫu</small><h1>${menu.find((x) => x[0] === a)[2]}</h1></div><div class="toolbar">${a === "parts" ? B(ic("box") + " Danh mục hệ thống", "library") + B(ic("add") + " Thêm thành phần", "new", "primary") : a === "mine" ? tag("Phiếu đã phát hành", "green") : a === "settings" ? tag("8 nhóm thiết lập", "blue") : a === "audit" ? tag("Phân tích minh họa", "blue") : tag("Kỳ 12/2026", "gray")}</div></div>`;
    $("view").innerHTML = {
      parts,
      check,
      mine,
      settings: config,
      period,
      source: inputs,
      release,
      templates,
      audit,
    }[a]();
    if (a === "parts") {
      search.value = s.q;
      if (!search.parentNode) island.append(search);
      list();
    } else {
      search.remove();
    }
    if ($("proof")) $("proof").disabled = !!s.stage;
    if ($("scope") && s.scope) {
      $("scope").selectedIndex = s.scope;
      $("scope").dispatchEvent(new Event("change", { bubbles: true }));
    }
    tell(note);
    $("view").classList.toggle("entrance", false);
    if (change) {
      void $("view").offsetWidth;
      $("view").classList.add("entrance");
    }
    if (scroll) {
      container.scrollTop = 0;
      window.scrollTo(0, 0);
    }
  }
  function track(text) {
    s.changed.push(text);
    render(text);
  }
  function stepTo(n, text) {
    s.stage = n;
    track(text);
  }
  function help() {
    popup(
      "Thử quy trình trong 3 phút",
      `<div>${row("1 · Tìm thành phần", "Ở góc Kế toán, gõ “Nhóm C”, xem nơi sử dụng và thử công thức. Thử chia cho 0 hoặc nhân bản thành mã mới.", "", "box")}${row("2 · Đối chiếu kỳ lương", "Vào Dữ liệu đầu vào, chọn mã khoản chi tiết, thử đối chiếu thu một phần hoặc đủ. Vào Kiểm tra thực lĩnh, bật Hiện số.", "", "calc")}${row("3 · Duyệt và khóa", "Từ Kỳ lương, trình Giám đốc. Chuyển góc nhìn, duyệt và khóa, sau đó chuyển về Kế toán để phát hành.", "", "tick")}${row("4 · Xem như nhân viên", "So hai kỳ, chọn dòng cần hỏi, chuyển vai Nhân sự để trả lời. Chỉ nhân viên xác nhận phiếu.", "", "slip")}</div>${info("Bản mẫu cục bộ có thể đổi vai để duyệt giao diện. Chưa có máy chủ phân quyền. Không nhập dữ liệu thật. Mọi thay đổi mất khi tải lại.", "amber")}`,
      B("Đã hiểu", "close", "primary"),
    );
  }
  function ask(n) {
    popup(
      "Khiếu nại phiếu lương",
      `${sel(
        "question",
        "Thành phần",
        seed.slip.map((x) => x.order + ". " + x.label),
        seed.slip[n - 1].order + ". " + seed.slip[n - 1].label,
      )}<label>Nội dung bắt buộc<textarea id="reason" rows="4" maxlength="360" placeholder="Ví dụ · Xin kiểm tra khoản tạm ứng trong kỳ."></textarea></label>${info("Yêu cầu chỉ hiển thị trong phiên thử. Không nhập dữ liệu thật.")}`,
      B("Hủy", "close") + B("Ghi yêu cầu mẫu", "file", "primary"),
    );
  }
  function confirmAction(text, n) {
    popup(
      "Xác nhận thao tác",
      `${info(E(text), "amber")}<p class="note">Một hồ sơ giả định. Không có thông báo hoặc lệnh chi thật.</p>`,
      B("Quay lại", "close") + B("Xác nhận", "ok:" + n, "primary"),
    );
  }
  function action(cmd) {
    const [a, v] = cmd.split(":"),
      i = Number(v);
    if (
      [
        "new",
        "part",
        "test",
        "clone",
        "library",
        "savePart",
        "addLib",
      ].includes(a) &&
      s.role !== 0
    )
      return;
    if (a === "go") return jump(v);
    if (a === "focusSource") return focusSource(v);
    if (a === "bank") return matchPanel();
    if (a === "showBank" && s.stage >= 3 && s.role < 2) {
      s.hide = !s.hide;
      render("", false);
      return matchPanel();
    }
    if (a === "mapping" && s.role === 0) return mapDialog();
    if (a === "choosePeriod" && s.stage === 4 && [11, 12].includes(i)) {
      selectPeriod(i);
      render();
      return;
    }
    if (a === "role")
      return roleTo(i, i === 2 ? "release" : i === 3 ? "mine" : "period");

    if (a === "help") return help();
    if (a === "close") return closeDialog();
    if (a === "mask") {
      s.hide = !s.hide;
      render("", false);
      return;
    }
    if (a === "clear" || a === "filter") {
      clearFilters();
      if (a === "filter") s.filter = i;
      render("", false);
      return;
    }
    if (a === "pg") {
      s.page = i;
      list();
      $("results").querySelector(".tablezone")?.scrollTo(0, 0);
      $("search").scrollIntoView({ block: "center" });
      return;
    }
    if (a === "sort") {
      s.priority = !s.priority;
      s.page = 0;
      list();
      return;
    }
    if (a === "part") return part(v);
    if (a === "new" || a === "clone" || a === "test")
      return openEditor(v, a === "test");
    if (a === "evaluate") return tryFormula();
    if (a === "zero") {
      $("formula").value = "=NHOM_C/0";
      dirty = true;
      tryFormula();
      return;
    }
    if (a === "insert") {
      const e = $("formula");
      if (!e.value) e.value = "=";
      const end = e.selectionStart,
        k = e.value.slice(0, end).match(/[A-ZĐ_][A-ZĐ_0-9]*$/i)?.[0] || "";
      e.setRangeText(v, end - k.length, e.selectionEnd, "end");
      e.focus();
      dirty = true;
      matches();
      $("calcResult").innerHTML = "";
      return;
    }
    if (a === "savePart") return savePart();
    if (a === "library") return library();
    if (a === "addLib") {
      const checked = [...root.querySelectorAll("input.lib:checked")].map(
        (e) => e.value,
      );
      if (checked.some((id) => s.bin.some((r) => r.id === id)))
        return error("Mã đã nằm trong thùng rác. Hãy khôi phục để dùng lại.");
      if (!checked.length) return error("Chọn ít nhất một thành phần.");
      s.rows.push(
        ...seed.available
          .filter((x) => checked.includes(x.id) && !pick(x.id))
          .map((r) => ({ ...r, source: "Mặc định", draft: true })),
      );
      clearFilters();
      if (checked.length === 1) s.q = checked[0].replace(/^/, "");
      closeDialog(true);
      render(
        "Đã thêm " +
          checked.length +
          " mục trong phiên thử. Cần xác minh kiểu và nguồn trước khi dùng.",
      );
      return;
    }
    if (a === "proof" && !s.stage && s.role === 0) {
      s.canEarn = $("proof").selectedIndex === 0;
      s.receipt = true;
      track(s.canEarn ? "Đã đối chiếu thu đủ" : "Nhóm D chờ đủ điều kiện");
      return;
    }
    if (a === "advance" && !s.stage && s.role === 0) {
      s.advance = i;
      render("Đã đổi tình huống tạm ứng trên bản mẫu.");
      return;
    }
    if (a === "submit" && s.role === 0 && !remaining() && !s.stage)
      return decision(
        "Trình Giám đốc duyệt?",
        "Kỳ 12/2026 · NV-M01 · Bản " +
          s.revisionNo +
          ". Thực lĩnh mẫu " +
          fmt(net()) +
          ". Tạm khóa chỉnh sửa trong lúc chờ duyệt.",
        () => {
          s.reason = "";
          stepTo(1, "Kế toán đã trình Giám đốc.");
        },
        "Trình duyệt",
      );
    if (a === "approve" && s.role === 1 && s.stage === 1)
      return confirmAction(
        "Duyệt bản tháng 12/2026 từ Kế toán? Số phải chi mẫu " +
          fmt(net()) +
          ". Chưa phát hành phiếu.",
        a,
      );
    if (a === "return" && s.role === 1 && s.stage === 1)
      return decision(
        "Trả lại bảng tháng 12?",
        "Kế toán sẽ thấy lý do và phải kiểm tra lại trước khi trình.",
        (why) => {
          s.reason = why;
          s.revisionNo++;
          stepTo(0, "Giám đốc đã trả lại. Tạo bản tính mới.");
        },
        "Trả lại",
        true,
      );
    if (a === "lock" && s.stage === 2 && s.role === 1)
      return confirmAction(
        "Khóa dữ liệu kỳ này với số phải chi mẫu " +
          fmt(net()) +
          "? Sau khóa phải lập kỳ điều chỉnh riêng.",
        a,
      );
    if (a === "publish" && s.stage >= 3 && [0, 2].includes(s.role)) {
      if (s.stage === 4) {
        render("Đã có biên nhận cho phiên bản này. Không tạo thêm thư.");
        return;
      }
      return confirmAction(
        "Phát hành phiếu tháng 12 trong phiên thử? Email mẫu chỉ chứa đường dẫn.",
        a,
      );
    }
    if (a === "confirmSlip" && !s.confirm && s.area === "mine")
      return confirmAction(
        "Xác nhận bạn đã đối chiếu phiếu " +
          slipNumbers().period +
          " phiên bản 1?",
        a,
      );
    if (a === "ok") {
      closeDialog(true);
      if (v === "approve" && s.role === 1 && s.stage === 1)
        stepTo(2, "Giám đốc đã duyệt.");
      if (v === "lock" && s.role === 1 && s.stage === 2) {
        s.locked = Object.freeze({
          ...scenario(s.canEarn, s.advance),
          rev: s.revisionNo,
          other: s.extra,
          adv: s.advance,
          eligible: s.canEarn,
        });
        stepTo(3, "Đã khóa kỳ mẫu. Chưa hạch toán và chưa chi trả.");
      }
      if (v === "publish" && s.stage === 3 && [0, 2].includes(s.role)) {
        selectPeriod(12);
        stepTo(4, "Đã tạo một biên nhận mẫu, không phát email thật.");
      }
      if (v === "confirmSlip" && s.area === "mine" && (!s.inquiry || s.note)) {
        s.confirm = true;
        render("Đã xác nhận phiếu mẫu.");
      }
      return;
    }
    if (a === "ask" && s.area === "mine" && !s.confirm) {
      if (s.inquiry && !s.note) return tell("Đã có yêu cầu đang xử lý.");
      return ask(i);
    }
    if (a === "file") {
      const txt = $("reason").value.trim();
      if (!txt) return error("Cần nêu nội dung muốn kiểm tra.");
      s.inquiry = $("question").value + " · " + txt;
      s.note = "";
      s.confirm = false;
      closeDialog(true);
      render("Đã ghi yêu cầu. Phiếu cũ vẫn giữ nguyên.");
      return;
    }
    if (a === "answer" && s.role === 2) {
      let ans = $("reply").value.trim();
      if (!ans) return tell("Cần nhập phản hồi mẫu.");
      s.note = ans;
      render("Đã ghi phản hồi mẫu. Chưa thay đổi số tiền.");
      return;
    }
    if (a === "sliptab") {
      s.sliptab = i;
      render("", false);
      return;
    }
    if (a === "template") {
      s.template = i;
      render("", false);
      return;
    }
    if (a === "up" || a === "down") {
      move(i, i + (a === "up" ? -1 : 1));
      return;
    }
    if (a === "tab" || a === "category") {
      s[a] = i;
      if (a === "category") s.tab = 0;
      render("", false);
      return;
    }
    if (a === "settingLink") {
      s.settingLink = !s.settingLink;
      render("Vẫn cùng mục và cùng phạm vi cấu hình.");
      return;
    }
    return featureAction(a, v, i);
  }
  function move(from, to) {
    if (
      from === null ||
      from === to ||
      from < 0 ||
      to < 0 ||
      to >= s.order.length
    )
      return;
    const [item] = s.order.splice(from, 1);
    s.order.splice(to, 0, item);
    render("Đã đổi thứ tự hiển thị. Không thay công thức.", false);
  }
  listen("dragstart", (e) => {
    const r = e.target.closest("[data-dr]");
    if (r) {
      drag = +r.dataset.dr;
      e.dataTransfer.setData("text/plain", String(drag));
    }
  });
  listen("dragover", (e) => {
    if (e.target.closest("[data-dr]")) e.preventDefault();
  });
  listen("drop", (e) => {
    const r = e.target.closest("[data-dr]");
    if (r) {
      e.preventDefault();
      move(drag, +r.dataset.dr);
      drag = null;
    }
  });
  listen("dragend", () => (drag = null));
  listen("click", (e) => {
    const b = e.target.closest("button[data-act]");
    if (b && !b.disabled) action(b.dataset.act);
  });
  listen("input", (e) => {
    const k = e.target.id;
    if (k === "search") {
      s.selected = [];
      s.q = e.target.value;
      s.page = 0;
      list();
    }
    if ($("popup").open && $("popup").contains(e.target)) {
      dirty = true;
      if ($("err")) $("err").textContent = "";
      if (k === "ename" && !$("eid").dataset.custom)
        $("eid").value = fold(e.target.value)
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 94);
      if (k === "eid") e.target.dataset.custom = "1";
      if (k === "formula") matches();
      if ($("calcResult")) $("calcResult").textContent = "";
    }
  });
  listen("change", (e) => {
    let k = e.target.id,
      v = e.target.value;
    if (k === "role")
      roleTo(
        e.target.selectedIndex,
        ["period", "period", "source", "mine"][e.target.selectedIndex],
      );
    if (k === "bankMode") {
      s.bankMode = e.target.selectedIndex;
      matchPanel();
      $("bankMode").focus();
    }
    if (k === "navmobile") jump(v);
    if (k === "type" || k === "status") {
      s.selected = [];
      s[k] = v;
      s.page = 0;
      list();
    }
    if (k === "enat") conditional();
    if (k === "etax") $("partial").hidden = v !== "Miễn một phần";
    if (k === "scope") s.scope = e.target.selectedIndex;
    if (k === "scope")
      $("direction").innerHTML = info(
        [
          "Ưu tiên quy tắc riêng NV-M01.",
          "Áp dụng quy tắc chức danh. Không có ngoại lệ cá nhân.",
          "Áp dụng quy tắc bộ phận. Không có ngoại lệ cá nhân hoặc chức danh.",
        ][e.target.selectedIndex],
        "green",
      );
  });
  $("help").innerHTML = ic("help", 19);
  render();

  function mapDialog() {
    const hints = {
      4: "Cần thống nhất chỉ tiêu số trước khi chia.",
      9: "Ghi nhận doanh số khác với căn cứ trả hoa hồng.",
      10: "Đơn vị nên là phần trăm. Chặn mẫu số bằng 0.",
      14: "Kiểm tra căn cứ, từng khoản nhân viên đóng và ngày hiệu lực.",
      17: "Số điểm và tiền được quy đổi là hai dữ liệu riêng.",
      22: "Cần duyệt có cộng vào dòng 27 hay không.",
      23: "Cần duyệt có cộng vào dòng 27 hay không.",
      24: "Cần duyệt có cộng vào dòng 27 hay không.",
      26: "Chỉ đối chiếu dữ liệu gốc. Không tạo phạt tự động.",
      27: "Cần xác nhận lương cơ bản và các dòng 22–24.",
      28: "Tổng phụ, tránh trừ hai lần.",
      29: "Không mặc định là căn cứ tính thuế.",
      30: "Chưa có quy tắc thuế được duyệt.",
      31: "Đề nghị dùng THUC_LINH đã trừ ứng một lần.",
    };
    const markup = seed.slip
      .map((x) => {
        const msg =
          hints[x.order] ||
          (x.order >= 18 && x.order <= 21
            ? "Kiểm tra cơ sở trước VAT, phần chia và điều kiện thu đủ."
            : "");
        const refs = x.mapping
          ? x.mapping
              .split(" + ")
              .map((k) => B(E(k), "part:" + k, "link mono"))
              .join(" + ")
          : tag(x.order < 4 ? "Hồ sơ nhân sự" : "Dòng tính từ phiếu", "blue");
        return (
          '<section class="mapped"><b class="stepn">' +
          x.order +
          "</b><div><h3>" +
          E(x.label) +
          "</h3><small>" +
          E(x.code) +
          "</small><div>" +
          refs +
          "</div><p>" +
          E(x.expression || "Chưa có mô tả cách tính") +
          "</p>" +
          (msg ? info(msg, "amber") : "") +
          "</div></section>"
        );
      })
      .join("");
    return popup(
      "Đối chiếu 31 dòng phiếu",
      info(
        "Mô tả mẫu. Nhấn một mã để tra danh mục. Ghi chú màu vàng là đề xuất cần xác minh.",
      ) +
        "<div>" +
        markup +
        "</div>",
      B("Đóng", "close"),
    );
  }

  function find() {
    if ($("popup").open || $("decision").open) return;
    if (s.role === 0) {
      if (s.area !== "parts") jump("parts");
      $("search").focus();
      $("search").select();
    }
  }
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        s.role === 0 &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        find();
      }
    },
    { signal: abort.signal },
  );
  return {
    find,
    settings: () => jump("settings"),
    dispose() {
      abort.abort();
      island.remove();
    },
  };
}
