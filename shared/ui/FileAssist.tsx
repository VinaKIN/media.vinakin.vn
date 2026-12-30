"use client";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { FileSpreadsheet, X } from "lucide-react";
import {
  readSheets,
  writeXlsx,
  maxFile,
  parseText,
  type Sheet,
} from "../data/logic/sheet";
import {
  allowedColumn,
  eligibleField,
  columnFor,
  readValue,
} from "../data/logic/form-file";

type Control = HTMLInputElement | HTMLTextAreaElement;
type Field = { node: Control; label: string; type: string; initial: string };
const group = 'form,dialog[open],[role="dialog"]';
const here = (el: HTMLElement) =>
  el.isConnected &&
  el.getClientRects().length > 0 &&
  !el.closest("[inert],[hidden],[aria-hidden=true]");
function caption(node: Control) {
  const label = node.labels?.[0]?.cloneNode(true);
  if (label instanceof HTMLElement) {
    label
      .querySelectorAll(
        "input,textarea,select,button,small,svg,datalist,[role=alert]",
      )
      .forEach((x) => x.remove());
    const text = label.textContent
      ?.trim()
      .replace(/\s+/g, " ")
      .replace(/\s*[*:]\s*$/, "");
    if (text) return text;
  }
  return node.getAttribute("aria-label") || node.placeholder || "";
}
function fields(form: HTMLElement): Field[] {
  if (
    form.closest("[data-vk-local],[role=search]") ||
    form.querySelector(
      "input[type=password],[autocomplete=one-time-code],[autocomplete=username]",
    )
  )
    return [];
  return Array.from(form.querySelectorAll<Control>("input,textarea")).flatMap(
    (node) => {
      if (
        node.closest(group) !== form ||
        !here(node) ||
        node.readOnly ||
        node.matches(":disabled") ||
        !["text", "email", "tel", "textarea", "date", "time"].includes(
          node.type,
        ) ||
        /password|token|auth|secret|pinCode|otp|salary|credential|creditLimit|debt|amount|price|webhook|accessKey|search|filter|bank|recipient/i.test(
          node.name + " " + node.id,
        )
      )
        return [];
      const label = caption(node);
      if (!eligibleField(label)) return [];
      const type =
        node.type === "text"
          ? /email|e-mail/i.test(label)
            ? "email"
            : /điện thoại|sđt|di động/i.test(label)
              ? "tel"
              : "text"
          : node.type;
      return [{ node, label, type, initial: node.value }];
    },
  );
}
// Hiện đúng nhóm vừa nhận dữ liệu, kể cả khi có nhiều lớp thu gọn.
function reveal(node: Control) {
  for (let el = node.parentElement; el; el = el.parentElement) {
    if (el instanceof HTMLDetailsElement) el.open = true;
  }
}
function reviewFields(
  trigger: HTMLButtonElement,
  nodes: Control[],
  before: Field[],
  form: HTMLElement,
) {
  const bar = trigger.parentElement;
  if (!bar) return;
  bar.querySelectorAll(".vk-review-fields").forEach((el) => el.remove());
  if (!nodes.length) return;
  nodes.forEach(reveal);
  const jump = document.createElement("button");
  jump.type = "button";
  jump.className = "vk-utility vk-review-fields";
  jump.textContent = "Xem ô vừa điền";
  let index = 0;
  jump.onclick = () => {
    const active = nodes.filter(
      (node) => here(node) && !node.matches(":disabled"),
    );
    if (!active.length) {
      jump.remove();
      return;
    }
    const node = active[index % active.length];
    reveal(node);
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "center", inline: "nearest" });
    const status = trigger.nextElementSibling;
    if (status)
      status.textContent =
        "Ô " +
        ((index % active.length) + 1) +
        "/" +
        active.length +
        " · " +
        caption(node);
    index++;
  };
  const undo = document.createElement("button");
  undo.type = "button";
  undo.className = "vk-utility vk-review-fields";
  undo.textContent = "Hoàn tác nhập";
  const route = location.href;
  const applied = nodes.map((node) => ({
    node,
    value: node.value,
    previous: before.find((f) => f.node === node),
  }));
  undo.onclick = () => {
    undo.disabled = true;
    let restored = 0;
    for (const { node, value, previous } of applied) {
      if (
        !previous ||
        location.href !== route ||
        !here(node) ||
        node.matches(":disabled") ||
        node.readOnly ||
        node.closest(group) !== form ||
        node.value !== value ||
        caption(node) !== previous.label
      )
        continue;
      flushSync(() => fill(node, previous.initial));
      if (node.value === previous.initial) restored++;
      node.removeAttribute("data-vk-filled");
    }
    const status = trigger.nextElementSibling;
    if (status)
      status.textContent =
        "Đã hoàn tác " +
        restored +
        "/" +
        applied.length +
        " ô." +
        (restored < applied.length ? " Giữ nguyên các ô đã thay đổi." : "");
    undo.remove();
    jump.remove();
    trigger.focus({ preventScroll: true });
  };
  bar.append(jump, undo);
  for (const node of nodes) {
    node.setAttribute("data-vk-filled", "");
    setTimeout(() => node.removeAttribute("data-vk-filled"), 6000);
  }
  const target = nodes[0];
  requestAnimationFrame(() => {
    if (here(target))
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
function download(list: Field[]) {
  const url = URL.createObjectURL(
    new Blob(
      [writeXlsx([{ name: "Nhập liệu", rows: [list.map((f) => f.label)] }])],
      {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    ),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "VinaKIN-mau-nhap.xlsx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function fill(node: Control, value: string) {
  const proto =
    node instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(node, value);
  node.dispatchEvent(new Event("input", { bubbles: true }));
  node.dispatchEvent(new Event("change", { bubbles: true }));
}
function Assist({
  source,
  list,
  finish,
}: {
  source: HTMLElement;
  list: Field[];
  finish: (count: number, skipped?: number, filled?: Control[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [books, book] = useState<Sheet[]>([]),
    [sheet, choose] = useState(0),
    [row, pick] = useState(1),
    [mapping, map] = useState<number[]>([]),
    [all, showAll] = useState(false),
    [replace, overwrite] = useState(false),
    [paste, text] = useState(""),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const rows = books[sheet]?.rows || [],
    headers = rows[0] || [];
  function selectSheet(sheets: Sheet[], idx: number) {
    const next = sheets[idx];
    book(sheets);
    choose(idx);
    pick(1);
    overwrite(false);
    error("");
    const columns = list.map((f) => columnFor(f.label, next?.rows[0] || []));
    showAll(!columns.some((i) => i >= 0));
    map(
      columns.map((i) =>
        columns.indexOf(i) === columns.lastIndexOf(i) ? i : -1,
      ),
    );
  }
  async function read(file?: File) {
    if (busy) return;
    wait(true);
    selectSheet([], 0);
    try {
      if (file && file.size > maxFile)
        throw Error("Tệp vượt 10 MB. Hãy chia nhỏ.");
      const sheets = file
        ? await readSheets(file.name, await file.arrayBuffer(), true)
        : [{ name: "Dán từ bảng tính", rows: parseText(paste) }];
      const usable = sheets.filter(
        (s) => s.rows.length > 1 && s.rows[0].some((x) => x.trim()),
      );
      if (!usable.length)
        throw Error("Cần tiêu đề cột ở dòng đầu và ít nhất một dòng dữ liệu.");
      if (usable.some((s) => s.rows.length > 10001 || s.rows[0].length > 250))
        throw Error("Chọn tối đa 10.000 dòng và 250 cột cho một lần đọc.");
      const filtered = usable
        .map(({ name, rows }) => {
          const cols = rows[0].flatMap((label, i) =>
            allowedColumn(label) ? [i] : [],
          );
          return {
            name,
            rows: rows.map((row) => cols.map((index) => row[index] || "")),
          };
        })
        .filter((s) => s.rows[0].length > 0);
      if (!filtered.length)
        throw Error(
          "Không tìm thấy cột phù hợp. Kiểm tra tiêu đề hoặc dùng mẫu Excel.",
        );
      selectSheet(filtered, 0);
    } catch (e) {
      error(e instanceof Error ? e.message : "Không đọc được tệp.");
    } finally {
      wait(false);
    }
  }
  const preview = list.map((field, i) => {
    const raw = rows[row]?.[mapping[i]] ?? "";
    const value = readValue(raw, field.type);
    const note =
      mapping[i] < 0
        ? "Chưa ghép cột"
        : !raw.trim()
          ? "Ô trống"
          : !value ||
              (field.node.maxLength >= 0 && value.length > field.node.maxLength)
            ? "Bỏ qua do sai định dạng hoặc quá dài"
            : field.initial && !replace
              ? "Giữ giá trị hiện có"
              : field.initial === value
                ? "Không thay đổi"
                : "";
    return { field, value, note };
  });
  const valid = preview.filter((p) => !p.note && p.value);
  function apply() {
    const active = fields(source);
    if (
      !here(source) ||
      active.length !== list.length ||
      active.some(
        (f, i) =>
          f.node !== list[i].node ||
          f.initial !== list[i].initial ||
          f.label !== list[i].label ||
          f.type !== list[i].type,
      )
    ) {
      error("Biểu mẫu đã thay đổi. Đóng rồi mở lại để kiểm tra dữ liệu mới.");
      return;
    }
    // Một số biểu mẫu cập nhật cả hồ sơ từ giá trị của lần render gần nhất.
    // Phải hoàn tất từng thay đổi để ô kế tiếp không khôi phục dữ liệu cũ.
    for (const { field, value } of valid) {
      const { node } = field;
      if (
        !value ||
        !here(node) ||
        node.readOnly ||
        node.matches(":disabled") ||
        node.value !== field.initial ||
        node.closest(group) !== source
      )
        continue;
      flushSync(() => fill(node, value));
      // Combo xác nhận lựa chọn khi rời ô. Không chọn gợi ý đầu tiên.
      if (
        node.isConnected &&
        node.matches('.ui-combo input[role="combobox"]')
      ) {
        flushSync(() => {
          node.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        });
      }
    }
    const kept = valid.filter(
      ({ field, value }) =>
        field.node.isConnected && field.node.value === value,
    );
    finish(
      kept.length,
      valid.length - kept.length,
      kept.map((item) => item.field.node),
    );
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Nhập từ tệp"
      data-vk-local=""
      className="vk-local-modal"
      onCancel={(e) => {
        e.preventDefault();
        finish(0);
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <strong>Nhập từ tệp</strong>
        <button
          type="button"
          aria-label="Đóng nhập tệp"
          onClick={() => finish(0)}
        >
          <X size={18} />
        </button>
      </header>
      <div className="vk-local-content">
        <p>
          Chọn một dòng để điền vào biểu mẫu đang mở. Bạn vẫn cần kiểm tra và
          bấm lưu trên biểu mẫu.
        </p>
        <label
          className="vk-drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files[0]) void read(e.dataTransfer.files[0]);
          }}
        >
          <FileSpreadsheet />
          Chọn hoặc kéo thả tệp
          <small>Excel .xlsx, CSV, TSV, TXT · UTF-8 · tối đa 10 MB</small>
          <input
            type="file"
            disabled={busy}
            accept=".xlsx,.csv,.tsv,.txt"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
              e.target.value = "";
            }}
          />
        </label>
        <div className="vk-local-pair">
          <button type="button" onClick={() => download(list)}>
            Tải mẫu Excel
          </button>
          <small>Chỉ xử lý trên thiết bị này.</small>
        </div>
        <details>
          <summary>Dán dữ liệu từ bảng tính</summary>
          <textarea
            aria-label="Dữ liệu có dòng tiêu đề"
            placeholder="Sao chép cả dòng tiêu đề và dữ liệu"
            value={paste}
            maxLength={200000}
            onChange={(e) => text(e.target.value)}
          />
          <button
            type="button"
            disabled={busy || !paste.trim()}
            onClick={() => void read()}
          >
            Đọc nội dung
          </button>
        </details>
        {busy && <p role="status">Đang đọc…</p>}
        {err && <p role="alert">{err}</p>}
        {!!rows.length && (
          <>
            <div className="vk-local-pair">
              <label>
                Trang tính
                <select
                  value={sheet}
                  onChange={(e) => selectSheet(books, Number(e.target.value))}
                >
                  {books.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Dòng dữ liệu
                <select
                  value={row}
                  onChange={(e) => {
                    pick(Number(e.target.value));
                    overwrite(false);
                  }}
                >
                  {rows.slice(1).map((r, i) => (
                    <option key={i} value={i + 1}>
                      {i + 2} · {r.find((x) => x.trim())?.slice(0, 55)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {list.some((f) => f.initial) && (
              <label className="vk-tick">
                <input
                  type="checkbox"
                  checked={replace}
                  onChange={(e) => overwrite(e.target.checked)}
                />
                Cho phép thay giá trị đang có ở các trường đã ghép
              </label>
            )}
            {mapping.includes(-1) && (
              <label className="vk-tick">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => showAll(e.target.checked)}
                />{" "}
                Hiện thêm {mapping.filter((i) => i < 0).length} trường chưa ghép
                để chọn cột
              </label>
            )}
            {preview.map(
              ({ field: f, value, note }, i) =>
                (all || mapping[i] >= 0) && (
                  <label key={i} className="vk-match">
                    {f.label}
                    <select
                      aria-label={"Cột cho " + f.label}
                      value={mapping[i]}
                      onChange={(e) => {
                        if (e.target.value === "-1") showAll(true);
                        map(
                          mapping.map((v, j) =>
                            i === j ? Number(e.target.value) : v,
                          ),
                        );
                        overwrite(false);
                      }}
                    >
                      <option value={-1}>Bỏ qua</option>
                      {headers.map((h, k) => (
                        <option key={k} value={k}>
                          {k + 1} · {h.slice(0, 80)}
                        </option>
                      ))}
                    </select>
                    <small>
                      {note || (f.initial ? f.initial + " → " : "")}
                      {!note && value}
                    </small>
                  </label>
                ),
            )}
          </>
        )}
      </div>
      <footer>
        <button type="button" onClick={() => finish(0)}>
          Hủy
        </button>
        <button
          type="button"
          className="vk-accept"
          disabled={!valid.length || busy}
          onClick={apply}
        >
          Điền {valid.length} trường
        </button>
      </footer>
    </dialog>
  );
}
export function installFileAssist() {
  const buttons = new Map<HTMLElement, HTMLElement>();
  let frame = 0,
    dismiss: (() => void) | undefined;
  function launch(form: HTMLElement, trigger: HTMLButtonElement) {
    if (dismiss) return;
    const list = fields(form);
    if (!list.length) return;
    const host = document.createElement("div");
    host.dataset.vkLocal = "";
    document.body.append(host);
    const root = createRoot(host);
    function finish(count: number, skipped = 0, filled?: Control[]) {
      dismiss = undefined;
      root.unmount();
      host.remove();
      trigger.focus({ preventScroll: true });
      if (filled) reviewFields(trigger, filled, list, form);
      const status = trigger.nextElementSibling;
      if (status)
        status.textContent = skipped
          ? "Đã điền " +
            count +
            " trường. Kiểm tra lại " +
            skipped +
            " trường thay đổi hoặc không nhận đúng giá trị."
          : count
            ? "Đã điền " + count + " trường · Kiểm tra trước khi lưu."
            : "";
    }
    dismiss = () => finish(0);
    root.render(<Assist source={form} list={list} finish={finish} />);
  }
  function scan() {
    frame = 0;
    for (const [form, bar] of buttons)
      if (!bar.isConnected || !here(form) || !fields(form).length) {
        bar.remove();
        buttons.delete(form);
      }
    document.querySelectorAll<HTMLElement>(group).forEach((form) => {
      if (buttons.has(form) || !here(form) || form.closest("[data-vk-local]"))
        return;
      const list = fields(form);
      if (!list.length) return;
      const first = list[0].node;
      const where = first.closest(".sx-body") || form;
      if (!form.contains(where)) return;
      const bar = document.createElement("div");
      bar.className = "vk-file-bar";
      bar.dataset.vkLocal = "";
      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "vk-utility";
      trigger.textContent = "Nhập từ tệp";
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.onclick = (e) => {
        e.stopPropagation();
        launch(form, trigger);
      };
      const status = document.createElement("small");
      status.setAttribute("role", "status");
      bar.append(trigger, status);
      where.prepend(bar);
      buttons.set(form, bar);
    });
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(scan);
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["open", "hidden", "disabled", "readonly"],
  });
  schedule();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    dismiss?.();
    buttons.forEach((bar) => bar.remove());
    buttons.clear();
  };
}
