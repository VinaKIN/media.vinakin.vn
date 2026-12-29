import { useState } from "react";
import { UploadCloud, FileDown, Check } from "lucide-react";
import {
  maxFile,
  readSheets,
  parseText,
  type Sheet,
} from "../../../shared/data/logic/sheet";
import { match, checkRows, fields } from "../logic/inputs";
import { fold, units, shifts } from "../logic/model";
import { download } from "../Forms";
import { useDesk, Empty } from "./Desk";
const aliases: Record<string, string[]> = {
  id: ["ma nv", "mnv", "ma nhan su"],
  name: ["ho ten", "ten nhan vien"],
  org: ["don vi", "phong ban", "don vi cong tac"],
  title: ["chuc vu", "vi tri cong viec"],
  joined: ["ngay bat dau lam viec", "ngay vao"],
  shift: ["ca", "ma ca"],
};
const normalize = (s: string) =>
  fold(s)
    .replace(/\s*\(\*\)|\*/g, "")
    .trim();
const known = (name: string) =>
  Object.hasOwn(aliases, name) ||
  Object.keys(aliases).some((k) => aliases[k].includes(normalize(name)));
export function ImportPeople() {
  const { book, today, save, message, d, go } = useDesk();
  const [sheets, put] = useState<Sheet[]>([]),
    [index, choose] = useState(0),
    [step, set] = useState(0),
    [mapping, map] = useState<number[]>([]),
    [filter, change] = useState("all"),
    [paste, type] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [ignored, skip] = useState<number[]>([]),
    [page, jump] = useState(0);
  const period = today.slice(0, 7),
    list = fields("people", book, period, today);
  const [heads = [], ...data] = sheets[index]?.rows ?? [];
  const key = "vk.people.mapping.v2";
  function guess(h: string[]) {
    const exact = match(list, h.map(normalize));
    return list.map((f, i) =>
      exact[i] >= 0
        ? exact[i]
        : h.findIndex((s) => aliases[f.key]?.includes(normalize(s))),
    );
  }
  function pick(all: Sheet[], i: number) {
    const [h = [], ...rows] = all[i]?.rows ?? [];
    if (!rows.length || rows.length > 500) {
      fail("Cần tiêu đề và từ 1 đến 500 dòng dữ liệu trên trang tính.");
      return;
    }
    const mapped = guess(h);
    try {
      const cache: unknown = JSON.parse(localStorage.getItem(key) || "null");
      if (
        Array.isArray(cache) &&
        cache.length === list.length &&
        cache.every(
          (k: unknown) =>
            Number.isInteger(k) &&
            typeof k === "number" &&
            k >= 0 &&
            k < h.length,
        ) &&
        new Set(cache).size === cache.length
      ) {
        const signature = localStorage.getItem(key + ".head");
        if (signature === h.map((s) => fold(s)).join("|"))
          mapped.splice(0, list.length, ...cache.map(Number));
      }
    } catch {}
    put(all);
    choose(i);
    map(mapped);
    set(1);
    skip([]);
    jump(0);
    change("all");
    fail("");
  }
  async function load(file?: File) {
    if (!file || busy) return;
    wait(true);
    try {
      if (file.size > maxFile || !/[.](csv|xlsx)$/i.test(file.name))
        throw Error();
      pick(await readSheets(file.name, await file.arrayBuffer()), 0);
    } catch {
      fail("Chọn tệp CSV hoặc XLSX đọc được, tối đa 10 MB.");
    } finally {
      wait(false);
    }
  }
  const validMap =
    mapping.length === list.length &&
    mapping.every((i) => i >= 0) &&
    new Set(mapping).size === list.length;
  const values = data.map((row) =>
    Object.fromEntries(
      list.map((f, i) => {
        const s = row[mapping[i]]?.trim() ?? "",
          options =
            f.key === "org" ? units : f.key === "shift" ? shifts : undefined;
        return [
          f.key,
          options
            ? (Object.entries(options).find(
                ([, label]) => fold(label) === fold(s),
              )?.[0] ?? s)
            : s,
        ];
      }),
    ),
  );
  const issues =
    step === 2 ? checkRows("people", book, list, values).issues : [];
  const ok = issues.map((errors) => Object.keys(errors).length === 0);
  const good = values.filter((_, i) => ok[i] && !ignored.includes(i));
  function correct(row: number, col: number, value: string) {
    const next = structuredClone(sheets);
    next[index].rows[row + 1][mapping[col]] = value;
    put(next);
  }
  const guessed = guess(heads);
  return (
    <section className={"pp-box " + (step > 0 ? "pp-importing" : "")}>
      <div className="pp-steps">
        {["Tải tệp", "Ghép trường", "Kiểm tra và xác nhận"].map((title, i) => (
          <button
            key={title}
            aria-current={i === step ? "step" : undefined}
            disabled={i > step}
            onClick={() => set(i)}
          >
            {step > i && <Check size={16} />}
            {title}
          </button>
        ))}
      </div>
      <p className="pp-info">
        Chỉ dùng dữ liệu giả định. Tối đa 500 dòng mỗi lần. Không nhập tệp chứa
        lương, số CCCD, tài khoản hoặc thông tin cá nhân thật.
      </p>
      {error && (
        <p role="alert" className="ts-error">
          {error}
        </p>
      )}
      {busy && <progress aria-label="Đang đọc dữ liệu" />}
      {!step && (
        <>
          <label
            className="pp-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void load(e.dataTransfer.files[0]);
            }}
          >
            <UploadCloud size={36} />
            <b>Kéo thả hoặc chọn tệp Excel, CSV</b>
            <input
              type="file"
              accept=".xlsx,.csv"
              onChange={(e) => void load(e.target.files?.[0])}
            />
          </label>
          <button
            className="ts-btn"
            onClick={() =>
              download("Mau-ho-so.xlsx", [
                list.map((f) => f.label),
                list.map((f) => f.example),
              ])
            }
          >
            <FileDown size={17} />
            Tải mẫu Excel
          </button>
          <details>
            <summary>Dán bảng từ Excel</summary>
            <textarea
              rows={5}
              aria-label="Bảng từ Excel"
              value={paste}
              onChange={(e) => type(e.target.value)}
            />
            <button
              className="ts-btn"
              onClick={() => {
                try {
                  pick([{ name: "Bảng", rows: parseText(paste) }], 0);
                } catch {
                  fail("Không đọc được bảng.");
                }
              }}
            >
              Đọc bảng
            </button>
          </details>
          <h3>Lịch sử nhập</h3>
          {d.events
            .filter((x) => x.action === "Nhập hồ sơ")
            .map((x, i) => (
              <div key={i} className="pp-line">
                {x.details}
                <span>{new Date(x.at).toLocaleString("vi-VN")}</span>
              </div>
            ))}
        </>
      )}
      {step === 1 && (
        <>
          <div className="pp-bar">
            <select
              value={index}
              aria-label="Trang tính"
              onChange={(e) => pick(sheets, Number(e.target.value))}
            >
              {sheets.map((s, i) => (
                <option key={i} value={i}>
                  {s.name} · {s.rows.length - 1} dòng
                </option>
              ))}
            </select>
            {["all", "yes", "no"].map((v, i) => (
              <button
                key={v}
                className="pp-chip"
                aria-pressed={filter === v}
                onClick={() => change(v)}
              >
                {["Tất cả trường", "Đã ghép", "Chưa ghép"][i]} (
                {mapping.filter((k) => !i || (i === 1 ? k >= 0 : k < 0)).length}
                )
              </button>
            ))}
            <button className="ts-btn" onClick={() => map(guessed)}>
              Tự động ghép cột
            </button>
          </div>
          <div className="pp-scroll">
            <table>
              <thead>
                <tr>
                  <th>Trường bắt buộc</th>
                  <th>Cột trong tệp</th>
                  <th>Xem trước</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {list.map((f, i) => {
                  const valid = mapping[i] >= 0,
                    duplicate =
                      valid &&
                      mapping.filter((k) => k === mapping[i]).length > 1;
                  return (
                    (filter === "all" || (filter === "yes") === valid) && (
                      <tr key={f.key}>
                        <td>{f.label} *</td>
                        <td>
                          <select
                            aria-label={f.label}
                            aria-invalid={!valid || duplicate}
                            value={mapping[i]}
                            onChange={(e) =>
                              map(
                                mapping.map((k, j) =>
                                  i === j ? Number(e.target.value) : k,
                                ),
                              )
                            }
                          >
                            <option value={-1}>Chọn cột…</option>
                            {heads.map((h, j) => (
                              <option key={j} value={j}>
                                {h || "Cột " + (j + 1)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>{values[0]?.[f.key] || "—"}</td>
                        <td>
                          <span
                            className={
                              "pp-badge " +
                              (valid && !duplicate ? "good" : "warn")
                            }
                          >
                            {duplicate
                              ? "Trùng cột"
                              : !valid
                                ? "Chưa ghép"
                                : guessed[i] === mapping[i]
                                  ? "Khớp tên trường"
                                  : "Ghép thủ công"}
                          </span>
                        </td>
                      </tr>
                    )
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="pp-bar">
            <button
              className="ts-btn"
              disabled={!validMap}
              onClick={() => {
                const header = heads.map(normalize);
                if (
                  header.some(
                    (h) =>
                      !known(h) && !list.some((f) => normalize(f.label) === h),
                  )
                ) {
                  message(
                    "Để bảo vệ dữ liệu, chỉ lưu cấu hình với tiêu đề cột chuẩn.",
                  );
                  return;
                }
                localStorage.setItem(key, JSON.stringify(mapping));
                localStorage.setItem(key + ".head", heads.map(fold).join("|"));
                message("Đã lưu ghép cột");
              }}
            >
              Lưu ghép cột
            </button>
            <button
              disabled={!validMap}
              className="ts-btn ts-main"
              onClick={() => set(2)}
            >
              Kiểm tra dữ liệu
            </button>
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div className="pp-bar">
            <b>
              {data.length} dòng · {ok.filter(Boolean).length} hợp lệ ·{" "}
              {ok.filter((x) => !x).length} lỗi
            </b>
            <button
              className="ts-btn"
              disabled={ok.every(Boolean)}
              onClick={() =>
                download("Kiem-tra-ho-so.xlsx", [
                  ["Dòng", "Trường", "Lỗi"],
                  ...issues.flatMap((err, i) =>
                    Object.entries(err).map(([k, v]) => [
                      String(i + 2),
                      list.find((f) => f.key === k)?.label ?? k,
                      v,
                    ]),
                  ),
                ])
              }
            >
              Tải bảng lỗi
            </button>
          </div>
          <div className="pp-scroll">
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Chọn dòng hợp lệ"
                      checked={
                        good.length > 0 &&
                        good.length === ok.filter(Boolean).length
                      }
                      onChange={(e) =>
                        skip(e.target.checked ? [] : values.map((_, i) => i))
                      }
                    />
                  </th>
                  <th>Dòng</th>
                  {list.map((f) => (
                    <th key={f.key}>{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {values.slice(page * 20, page * 20 + 20).map((row, j) => {
                  const i = j + page * 20;
                  return (
                    <tr key={i}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={"Chọn dòng " + (i + 2)}
                          disabled={!ok[i]}
                          checked={ok[i] && !ignored.includes(i)}
                          onChange={(e) =>
                            skip(
                              e.target.checked
                                ? ignored.filter((x) => x !== i)
                                : [...ignored, i],
                            )
                          }
                        />
                      </td>
                      <td>{i + 2}</td>
                      {list.map((f, col) => (
                        <td key={f.key}>
                          <input
                            aria-label={f.label + " dòng " + (i + 2)}
                            aria-invalid={!!issues[i][f.key]}
                            value={row[f.key]}
                            onChange={(e) => correct(i, col, e.target.value)}
                          />
                          {issues[i][f.key] && (
                            <small className="ts-error">
                              {issues[i][f.key]}
                            </small>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!good.length && <Empty>Chọn dòng hợp lệ hoặc sửa ô báo lỗi.</Empty>}
          <div className="pp-bar">
            <button
              className="ts-btn"
              disabled={!page}
              onClick={() => jump(page - 1)}
            >
              Trước
            </button>
            {page + 1} / {Math.ceil(values.length / 20)}
            <button
              className="ts-btn"
              disabled={(page + 1) * 20 >= values.length}
              onClick={() => jump(page + 1)}
            >
              Sau
            </button>
            <span className="pp-grow" />
            <button
              className="ts-btn ts-main"
              disabled={!good.length}
              onClick={() => void save("", { kind: "import", rows: good })}
            >
              Xác nhận nhập {good.length} dòng
            </button>
          </div>
        </>
      )}
      <div className="pp-bar">
        {step > 0 && (
          <button className="pp-link" onClick={() => set(step - 1)}>
            Quay lại
          </button>
        )}
        <button className="pp-link" onClick={() => go({ tab: "list" })}>
          Về danh sách
        </button>
      </div>
    </section>
  );
}
