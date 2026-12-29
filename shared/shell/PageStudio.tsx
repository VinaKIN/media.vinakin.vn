"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Check,
  History,
  Settings,
  X,
  ArrowUpRight,
} from "lucide-react";
import {
  appNames,
  layoutKey,
  defaults,
  readStudio,
  changed,
  palettes,
  publish,
  type Layout,
  type StudioState,
  type AppKey,
} from "./layout";
import { activeAdmin, watchLayout, layoutEvent, openStudio } from "./preview";
import { useLayout, paint } from "./appearance";
import { studioCss } from "./studio-style";

const tabs = ["Trang và menu", "Nhận diện", "Chức năng", "Lịch sử"];
const groups = [
  ["marketing", "business", "chat", "hr"],
  ["people", "workflow", "payroll", "settings"],
];
function adminId() {
  return activeAdmin()?.id ?? "";
}
function currentPage(): AppKey {
  const page = location.pathname.split("/").pop()?.split(".")[0] || "index";
  return Object.hasOwn(appNames, page)
    ? (page as AppKey)
    : page === "index" || page.startsWith("marketing")
      ? "marketing"
      : "settings";
}
function load() {
  try {
    return readStudio(localStorage.getItem(layoutKey));
  } catch {
    throw Error("Không đọc được cấu hình. Dữ liệu cũ vẫn được giữ nguyên.");
  }
}
function message(e: unknown) {
  return e instanceof Error && e.name === "Error"
    ? e.message
    : "Không lưu được. Kiểm tra dung lượng trình duyệt.";
}
function path() {
  return location.pathname.includes("/v5/") ? "../" : "";
}
export function PageStudio({ standalone = false }: { standalone?: boolean }) {
  const current = useLayout();
  const id = useSyncExternalStore(watchLayout, adminId, () => "");
  const [start, edit] = useState<{ state: StudioState; by: string } | null>(
    null,
  );
  useEffect(() => {
    function show() {
      const by = adminId();
      if (!by) return;
      try {
        edit({ state: load(), by });
      } catch (e) {
        window.alert(message(e));
      }
    }
    window.addEventListener("vk-open-studio", show);
    return () => window.removeEventListener("vk-open-studio", show);
  }, []);
  useEffect(() => {
    const host = document.documentElement;
    host.dataset.vkBrand = current.brand;
    const update = () => {
      document
        .querySelectorAll<HTMLElement>(".vn-head .vn-mark b,#app .identity b>a")
        .forEach((node) => {
          node.dataset.vkBrand = current.brand;
          if (node.textContent !== current.brand)
            node.textContent = current.brand;
        });
    };
    update();
    const observer = new MutationObserver((entries) => {
      if (
        entries.some((e) =>
          [...e.addedNodes].some(
            (n) =>
              n instanceof Element &&
              (n.matches(".vn-head,.vn-mark,.identity") ||
                n.querySelector(".vn-mark,.identity")),
          ),
        )
      )
        update();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    if (standalone) {
      try {
        host.toggleAttribute(
          "data-vk-compact",
          current.density === "compact" ||
            (current.density === "personal" &&
              localStorage.getItem("vk.ui.compact.v1") === "1"),
        );
      } catch {}
    }
    return () => observer.disconnect();
  }, [current.brand, current.density, standalone]);
  return (
    <>
      <style>{studioCss + paint(current)}</style>
      {standalone && id && (
        <button
          className="vks-launch"
          type="button"
          onClick={openStudio}
          title="Chỉnh trang và menu"
        >
          <Settings size={17} />
          Chỉnh trang
        </button>
      )}
      {start &&
        start.by === id &&
        createPortal(
          <Editor initial={start.state} by={id} close={() => edit(null)} />,
          document.body,
        )}
    </>
  );
}

function Editor({
  initial,
  by,
  close,
}: {
  initial: StudioState;
  by: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [base, setBase] = useState(initial),
    [draft, setDraft] = useState(initial.current);
  const [tab, select] = useState(0),
    [target, choose] = useState(currentPage);
  const [notice, say] = useState(""),
    [busy, wait] = useState(false),
    [discard, ask] = useState(false);
  const changes = changed(base.current, draft);
  const dirty = !!changes.length;
  const color = palettes[draft.palette][1];
  const here = currentPage();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function update(patch: Partial<Layout>) {
    setDraft((d) => ({ ...d, ...patch }));
    say("");
    ask(false);
  }
  function exit() {
    if (busy) return;
    if (dirty) ask(true);
    else close();
  }
  function swap(id: AppKey, next: AppKey) {
    const apps = [...draft.apps],
      a = apps.findIndex((x) => x.id === id),
      b = apps.findIndex((x) => x.id === next);
    if (a < 0 || b < 0) return;
    [apps[a], apps[b]] = [apps[b], apps[a]];
    update({ apps });
  }
  async function save() {
    if (busy || !dirty) return;
    wait(true);
    try {
      function write() {
        const who = activeAdmin();
        if (!who || who.id !== by)
          throw Error(
            "Phiên đã đổi. Hãy mở lại bằng tài khoản Quản trị hệ thống.",
          );
        const next = publish(
          load(),
          draft,
          who,
          base.version,
          new Date().toISOString(),
        );
        localStorage.setItem(layoutKey, JSON.stringify(next));
        setBase(next);
        setDraft(next.current);
        ask(false);
        window.dispatchEvent(new Event(layoutEvent));
        say("Đã lưu bản " + next.version + " trên trình duyệt này.");
      }
      if (navigator.locks) await navigator.locks.request(layoutKey, write);
      else write();
    } catch (e) {
      say(message(e));
    } finally {
      wait(false);
    }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 65536) {
      say("Chọn ảnh PNG hoặc JPG tối đa 64 KB.");
      return;
    }
    wait(true);
    try {
      const img = await createImageBitmap(file);
      img.close();
      const reader = new FileReader();
      const logo = await new Promise<string>((ok, fail) => {
        reader.onload = () => ok(String(reader.result));
        reader.onerror = fail;
        reader.readAsDataURL(file);
      });
      update({ logo });
    } catch {
      say("Ảnh không đọc được. Hãy chọn ảnh khác.");
    } finally {
      wait(false);
    }
  }
  const actions = [
    [
      "Trường nhập và biểu mẫu",
      "Mở phần Thiết lập của ứng dụng đã chọn",
      "v5/permissions.html?studio=" + target + "#3.2",
    ],
    [
      "Thêm ứng dụng",
      "Tên, biểu tượng và chức năng riêng",
      "v5/permissions.html?studio=new#3.2",
    ],
    ["Nhóm người dùng", "Tạo nhóm và gán ứng dụng", "v5/permissions.html#3.8"],
    [
      "Vai trò và cấp bậc",
      "Tạo vai trò và quy định thao tác",
      "v5/permissions.html#3.1",
    ],
    [
      "Quyền theo phòng ban",
      "Xem phạm vi và đề xuất thay đổi",
      "settings.html#roles/departments",
    ],
    [
      "Mạng lưới vận hành",
      "Chỉnh điểm và xem lịch sử trên sơ đồ",
      "settings.html#overview",
    ],
    ["Cơ cấu tổ chức", "Đơn vị và người phụ trách", "settings.html#org/unit"],
    [
      "Chính sách và phê duyệt",
      "Đề xuất theo thẩm quyền, theo dõi kết quả",
      "settings.html#roles",
    ],
  ];
  return (
    <dialog
      className="vks-dialog"
      ref={dialog}
      aria-labelledby="vks-title"
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
    >
      <div className="vks-top">
        <div>
          <strong id="vks-title">Chỉnh trang và menu</strong>
          <small>Quản trị hệ thống · Bản thử trên trình duyệt này</small>
        </div>
        <button type="button" aria-label="Đóng chỉnh trang" onClick={exit}>
          <X size={18} />
        </button>
      </div>
      <div className="vks-tabs">
        {tabs.map((t, i) => (
          <button
            key={t}
            aria-pressed={tab === i}
            onClick={() => {
              select(i);
              say("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="vks-body" key={tab}>
        {tab < 2 && (
          <div className="vks-sample" style={{ backgroundColor: color }}>
            <span
              style={
                draft.logo
                  ? { backgroundImage: "url(" + draft.logo + ")" }
                  : undefined
              }
            >
              {!draft.logo && "VK"}
            </span>
            <b>{draft.brand}</b>
            <span>{draft.apps.find((a) => a.id === here)?.name}</span>
            <small>Xem trước</small>
          </div>
        )}
        {tab === 0 && (
          <>
            <p>
              Đổi tên, sắp xếp trong từng nhóm hoặc bỏ chọn để ẩn trên menu.
              Quyền truy cập được quản lý riêng.
            </p>
            {groups.map((ids, g) => {
              const items = draft.apps.filter((x) => ids.includes(x.id));
              return (
                <section key={g}>
                  <h3>{g ? "Nhân sự và công việc" : "Ứng dụng chính"}</h3>
                  {items.map((a, i) => {
                    const title = appNames[a.id];
                    return (
                      <div className="vks-row" key={a.id}>
                        <label>
                          <input
                            type="checkbox"
                            checked={!a.hidden}
                            disabled={a.id === "settings"}
                            aria-label={"Hiện " + title}
                            onChange={(e) =>
                              update({
                                apps: draft.apps.map((x) =>
                                  x === a
                                    ? { ...a, hidden: !e.target.checked }
                                    : x,
                                ),
                              })
                            }
                          />
                          {title}
                        </label>
                        <input
                          type="text"
                          aria-label={"Tên hiển thị " + title}
                          maxLength={42}
                          value={a.name}
                          onChange={(e) =>
                            update({
                              apps: draft.apps.map((x) =>
                                x === a ? { ...a, name: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <button
                          aria-label={"Đưa lên " + title}
                          disabled={!i}
                          onClick={() => swap(a.id, items[i - 1].id)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          aria-label={"Đưa xuống " + title}
                          disabled={i === items.length - 1}
                          onClick={() => swap(a.id, items[i + 1].id)}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </div>
                    );
                  })}
                </section>
              );
            })}
          </>
        )}
        {tab === 1 && (
          <>
            <h3>Thanh đầu</h3>
            <div className="vks-grid">
              <label>
                Tên hiển thị
                <input
                  type="text"
                  maxLength={18}
                  value={draft.brand}
                  onChange={(e) => update({ brand: e.target.value })}
                />
              </label>
              <label>
                Bố cục
                <select
                  value={draft.density}
                  onChange={(e) =>
                    update({ density: e.target.value as Layout["density"] })
                  }
                >
                  <option value="personal">Theo từng người</option>
                  <option value="normal">Tiêu chuẩn</option>
                  <option value="compact">Gọn</option>
                </select>
              </label>
            </div>
            <h3>Màu nhấn</h3>
            <div className="vks-grid">
              {(Object.keys(palettes) as Layout["palette"][]).map((k) => (
                <button
                  key={k}
                  aria-pressed={draft.palette === k}
                  onClick={() => update({ palette: k })}
                >
                  <i style={{ background: palettes[k][1] }} />
                  {palettes[k][0]}
                  {draft.palette === k && <Check size={16} />}
                </button>
              ))}
            </div>
            <h3>Logo thanh đầu</h3>
            <p>
              PNG hoặc JPG tối đa 64 KB. Chỉ dùng ảnh mẫu. Chứng từ đã phát hành
              giữ nguyên.
            </p>
            <input
              aria-label="Tải logo thanh đầu"
              type="file"
              disabled={busy}
              accept="image/jpeg,image/png"
              onChange={(e) => {
                void upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {draft.logo && (
              <button onClick={() => update({ logo: "" })}>Gỡ logo</button>
            )}
            <hr />
            <button onClick={() => update(defaults)}>
              Đặt lại cả giao diện và menu mẫu
            </button>
          </>
        )}
        {tab === 2 && (
          <>
            <label>
              Ứng dụng cần chỉnh trường nhập
              <select
                value={target}
                onChange={(e) => choose(e.target.value as AppKey)}
              >
                {draft.apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {dirty
                ? "Lưu hoặc bỏ thay đổi giao diện trước khi chuyển trang."
                : "Các biểu mẫu riêng mở trong phần phân quyền. Thay đổi nghiệp vụ cần đúng người duyệt."}
            </p>
            <div className="vks-grid">
              {actions.map(([name, desc, url]) => (
                <a
                  key={name}
                  href={dirty ? undefined : path() + url}
                  aria-disabled={dirty}
                >
                  <ArrowUpRight size={16} />
                  <b>{name}</b>
                  <small>{desc}</small>
                </a>
              ))}
            </div>
          </>
        )}
        {tab === 3 && (
          <>
            <h3>Giao diện và menu · Phiên bản {base.version}</h3>
            <p>
              Giữ 8 lần lưu gần nhất. Chọn một bản để xem trước, rồi lưu để khôi
              phục.
            </p>
            {!base.history.length && <p>Chưa có thay đổi được lưu.</p>}
            {base.history.map((h) => (
              <div className="vks-entry" key={h.version}>
                <div>
                  <b>{h.summary}</b>
                  <small>
                    {h.by} · {new Date(h.at).toLocaleString("vi-VN")} · Bản{" "}
                    {h.version + 1}
                  </small>
                </div>
                <button
                  onClick={() => {
                    update(h.before);
                    select(0);
                    say("Đang xem lại bản " + h.version);
                  }}
                >
                  <History size={15} /> Về bản {h.version}
                </button>
              </div>
            ))}
          </>
        )}
      </div>
      <div className="vks-foot">
        <span role="status">
          {discard
            ? "Bỏ các thay đổi chưa lưu?"
            : notice ||
              (dirty
                ? "Sẽ đổi " + changes.join(", ")
                : "Phiên bản " + base.version)}
        </span>
        {discard ? (
          <>
            <button onClick={() => ask(false)}>Tiếp tục sửa</button>
            <button onClick={close}>Bỏ thay đổi</button>
          </>
        ) : (
          <>
            <button onClick={exit}>Đóng</button>
            <button
              className="vks-save"
              disabled={!dirty || busy}
              onClick={save}
            >
              Lưu thay đổi
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
