import { ReceiveSheet } from "../../../shared/ui/SheetDrop";
import { suggestLabel } from "../logic/assistant";
import { isTopic, topicTitles, businessFields } from "../logic/operations";
import { previewBatch } from "../logic/directory";
import { CatalogAdd } from "./Catalog";
import { BatchList, UploadBundle } from "./Documents";
import { useState, useRef } from "react";
import { UploadCloud, FileDown, Check } from "lucide-react";
import {
  maxFile,
  readSheets,
  parseText,
  type Sheet,
} from "../../../shared/data/logic/sheet";
import {
  checkPeople,
  columnChoices,
  intakeFields,
  guessMapping,
  restrictedHeader as isRestricted,
  normalizeHeader,
  phoneKey,
} from "../logic/intake";
import { fold } from "../logic/model";
import { download } from "../Forms";
import { useDesk, Empty } from "./Desk";
export function ImportPeople() {
  const [mode, setMode] = useState<"update" | "create" | "both">("create"),
    [offset, selectHeader] = useState(0),
    [ack, acceptSkip] = useState(false);
  const { book, today, save, message, d, go, params } = useDesk();
  const source = params.get("excel") || "list";
  const topic = isTopic(source) ? source : undefined;
  const restrictedHeader = (h: string) =>
    !(
      (topic === "equipment" || topic === "assets") &&
      h.trim().toLowerCase() === "số lượng"
    ) && isRestricted(h);
  const update = mode === "update",
    both = mode === "both";
  const [result, filterResult] = useState("all");
  const [simple, setSimple] = useState(false);
  const exit = () =>
    params.has("excel") ? go({ excel: "" }) : go({ tab: "list" });
  const [options, setOptions] = useState(false);
  const title = topic
    ? topicTitles[topic]
    : source === "board"
      ? "Tiếp nhận & ứng tuyển"
      : source === "org"
        ? "Cơ cấu khi tiếp nhận"
        : "Hồ sơ nhân viên";
  const modeText = topic
    ? "Lưu nháp"
    : update
      ? "Cập nhật theo mã"
      : both
        ? "Thêm mới và cập nhật"
        : "Thêm mới";
  const [sheets, put] = useState<Sheet[]>([]),
    [index, choose] = useState(0),
    [step, set] = useState(0),
    [mapping, map] = useState<number[]>([]),
    [filter, change] = useState("all"),
    [paste, type] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [ignored, skip] = useState<number[]>([]),
    [lines, setLines] = useState<number[][]>([]),
    [reviewErrors, holdErrors] = useState<number[] | null>(null),
    [saving, setSaving] = useState(false),
    [page, jump] = useState(0);
  const savingNow = useRef(false);
  const table = useRef<HTMLDivElement>(null);
  const lineOf = (i: number) =>
    lines[index]?.[i + offset + 1] ?? i + offset + 2;
  const list = topic
    ? businessFields(topic, today)
    : intakeFields(book, today, update);
  const templateName =
    topic ??
    (source === "board"
      ? "tiep-nhan-ung-tuyen"
      : source === "org"
        ? "co-cau-tiep-nhan"
        : "ho-so");
  const example = list.filter((f) => {
    if (!f.optional || ["title", "phone", "workEmail"].includes(f.key))
      return true;
    if (topic === "standard") return !simple || f.key === "company";
    if (simple) return ["source", "appliedPosition"].includes(f.key);
    if (source === "org" && !update)
      return (
        f.group === "Thông tin nhận việc" || f.group === "Thông tin bổ sung"
      );
    if (source === "board")
      return (
        ["Ứng tuyển", "Thông tin bổ sung"].includes(f.group) ||
        ["position", "shift", "department", "birthday"].includes(f.key)
      );
    return true;
  });
  const exampleId =
    params.get("sample") === "248"
      ? topic === "contracts"
        ? "NS235"
        : "NS015"
      : "VNK01";
  const updateKeys = new Set(intakeFields(book, today, true).map((f) => f.key));
  const [header = [], ...data] = sheets[index]?.rows.slice(offset) ?? [];
  function completeHeaders(h: string[], rows: string[][]) {
    return Array.from(
      { length: Math.max(h.length, ...rows.map((r) => r.length)) },
      (_, k) => h[k] ?? "",
    );
  }
  const heads = completeHeaders(header, data);
  const key = "vk.people.mapping.v3." + (topic || mode);
  const guess = (h: string[]) => guessMapping(list, h);
  const choices = columnChoices(list, heads);
  const displayLabel = (col: number) =>
    list[col].key === "org" &&
    normalizeHeader(heads[mapping[col]] ?? "") === "bo phan"
      ? "Bộ phận"
      : list[col].label;
  function openSheets(all: Sheet[], positions: number[][]) {
    const first = all.findIndex(({ rows }) => {
      const start = rows[0]?.[0] === "Dữ liệu giả định" ? 1 : 0;
      const h = rows[start];
      if (!h || rows.length - start < 2 || rows.length - start > 501)
        return false;
      const cols = columnChoices(list, h);
      return list.every((f, k) => f.optional || cols[k].length > 0);
    });
    const withRows = all.findIndex(
      (s) => s.rows.length >= 2 && s.rows.length <= 501,
    );
    setLines(positions);
    pick(all, first >= 0 ? first : Math.max(0, withRows));
  }
  function pick(all: Sheet[], i: number, n?: number) {
    const source = all[i]?.rows ?? [];
    const start = n ?? (source[0]?.[0] === "Dữ liệu giả định" ? 1 : 0);
    const [first = [], ...rows] = source.slice(start);
    if (!rows.length || rows.length > 500) {
      fail("Cần tiêu đề và từ 1 đến 500 dòng dữ liệu trên trang tính.");
      return;
    }
    const h = completeHeaders(first, rows);
    const mapped = guess(h);
    acceptSkip(false);
    selectHeader(start);
    try {
      const cache: unknown = JSON.parse(localStorage.getItem(key) || "null");
      if (
        Array.isArray(cache) &&
        cache.length === list.length &&
        cache.every(
          (k: unknown) =>
            Number.isInteger(k) &&
            typeof k === "number" &&
            k >= -1 &&
            k < h.length &&
            (k < 0 || !restrictedHeader(h[k])),
        ) &&
        new Set(cache.filter((k) => k >= 0)).size ===
          cache.filter((k) => k >= 0).length
      ) {
        const signature = localStorage.getItem(key + ".head");
        if (
          !columnChoices(list, h).some((ids) => ids.length > 1) &&
          (signature === JSON.stringify(h.map(fold)) ||
            (!h.some((x) => x.includes("|")) &&
              signature === h.map(fold).join("|")))
        )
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
    filterResult("all");
    holdErrors(null);
    setOptions(false);
    fail("");
  }
  async function load(file?: File) {
    if (!file || busy) return;
    wait(true);
    try {
      if (file.size > maxFile || !/[.](csv|xlsx)$/i.test(file.name))
        throw Error();
      const positions: number[][] = [];
      const all = await readSheets(
        file.name,
        await file.arrayBuffer(),
        true,
        undefined,
        positions,
      );
      openSheets(all, positions);
    } catch (e) {
      fail(
        e instanceof Error && /^(Ô |Tệp |Cần )/.test(e.message)
          ? e.message
          : "Chọn tệp CSV hoặc XLSX đọc được, tối đa 10 MB.",
      );
    } finally {
      wait(false);
    }
  }
  const used = mapping.filter((k) => k >= 0);
  // Chọn rõ một cột trong nhóm đồng nghĩa cũng loại các cột còn lại
  // của riêng nhóm đó. Cột lạ và cột hạn chế luôn cần xác nhận riêng.
  const omitted = choices.flatMap((ids, k) =>
    ids.length > 1 && ids.includes(mapping[k])
      ? ids.filter((i) => !used.includes(i) && !restrictedHeader(heads[i]))
      : [],
  );
  const unmapped = heads
    .map((h, i) => ({ h, i }))
    .filter(({ i }) => !used.includes(i) && !omitted.includes(i));
  const required = list.every((f, i) => f.optional || mapping[i] >= 0);
  const has = (key: string) =>
    list.some((f, i) => f.key === key && mapping[i] >= 0);
  const proposed =
    step === 1 && !topic
      ? unmapped.flatMap(({ h, i }) => {
          const key = suggestLabel(h);
          const target = list.findIndex((f) => f.key === key);
          return target >= 0 && mapping[target] < 0 ? [{ h, i, target }] : [];
        })
      : [];
  const validMap =
    required &&
    (topic || (update ? used.length > 1 : has("title") || has("position"))) &&
    used.length === new Set(used).size &&
    !used.some((i) => i >= heads.length || restrictedHeader(heads[i])) &&
    (!unmapped.length || ack);
  const values = data.map((row) =>
    Object.fromEntries(
      list.map((f, i) => [f.key, row[mapping[i]]?.trim() ?? ""]),
    ),
  );
  const review =
    step === 2 && !topic
      ? checkPeople(book, values, today, both ? "both" : update)
      : undefined;
  const issues =
    step === 2 && topic
      ? previewBatch(book, topic, values, today)
      : (review?.issues ?? []);
  const warnings =
    review?.warnings
      .map((v, i) =>
        v && !ignored.includes(i) ? "Dòng " + lineOf(i) + " · " + v : "",
      )
      .filter(Boolean) ?? [];
  const revokes = review
    ? values.filter(
        (r, i) =>
          !ignored.includes(i) &&
          r.emailStatus === "Đã thu hồi" &&
          !!book.directory?.profiles[r.id.trim().toUpperCase()]?.details
            ?.workEmail,
      )
    : [];
  const known = new Set(book.staff.map((p) => p.id));
  const changes = values.map(
    (row) => update || (both && known.has(row.id?.toUpperCase())),
  );

  const ok = issues.map((errors) => Object.keys(errors).length === 0);
  const good = values.filter((_, i) => ok[i] && !ignored.includes(i));
  const errors = ok.flatMap((v, i) => (v ? [] : [i]));
  const visible =
    (result === "error" && reviewErrors) ||
    values
      .map((_, i) => i)
      .filter(
        (i) =>
          result === "all" ||
          (result === "error"
            ? !ok[i]
            : result === "skip"
              ? ignored.includes(i)
              : ok[i] &&
                !ignored.includes(i) &&
                (result === "update") === changes[i]),
      );
  const changed = good.filter(
    (row) => both && known.has(row.id.toUpperCase()),
  ).length;
  const maxPage = Math.max(1, Math.ceil(visible.length / 20));
  const cursor = Math.min(page, maxPage - 1);
  function changeResult(next: string) {
    holdErrors(next === "error" ? errors : null);
    filterResult(next);
    jump(0);
  }
  function findIssue() {
    const i = errors.find((row) => visible.includes(row)) ?? errors[0];
    if (i === undefined) return;
    const pos = visible.indexOf(i);
    if (pos < 0) changeResult("all");
    jump(Math.floor((pos < 0 ? i : pos) / 20));
    requestAnimationFrame(() => {
      const bad = table.current?.querySelector<HTMLElement>(
        'input[aria-invalid="true"],small.ts-error[tabindex]',
      );
      bad?.focus({ preventScroll: true });
      bad?.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: "instant",
      });
    });
  }
  const missingBranch = values.filter(
    (r, i) => ok[i] && !ignored.includes(i) && !changes[i] && !r.branch,
  ).length;
  function correct(row: number, col: number, value: string) {
    const next = structuredClone(sheets);
    next[index].rows[row + offset + 1][mapping[col]] = value;
    put(next);
  }
  const guessed = guess(heads);
  return (
    <section className={"pp-box " + (step > 0 ? "pp-importing" : "")}>
      <div className="pp-bar">
        <h2>Nhập Excel · {title}</h2>
        <span className="pp-grow" />
        <button className="pp-link" onClick={exit}>
          Trở về {params.get("view") ? "hồ sơ" : "nghiệp vụ"}
        </button>
      </div>
      <div className="pp-steps">
        {["Tải tệp", "Ghép trường", "Tùy chọn", "Kiểm tra và xác nhận"].map(
          (title, i) => (
            <button
              key={title}
              aria-current={
                i === (step === 2 ? 3 : options ? 2 : step) ? "step" : undefined
              }
              disabled={i > (step === 2 ? 3 : options ? 2 : step)}
              onClick={() => {
                set(i < 2 ? i : i === 2 ? 1 : 2);
                setOptions(i === 2);
              }}
            >
              {(step === 2 ? 3 : options ? 2 : step) > i && <Check size={16} />}
              {title}
            </button>
          ),
        )}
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
          {topic ? (
            <>
              <BatchList topic={topic} />
              <p className="pp-info">
                Kiểm tra từng dòng theo mã nhân viên. Bản nháp chỉ có hiệu lực
                sau khi xác nhận áp dụng.
              </p>
            </>
          ) : (
            <>
              <div className="pp-bar">
                <button
                  className="pp-chip"
                  aria-pressed={!update && !both}
                  onClick={() => setMode("create")}
                >
                  Thêm mới
                </button>
                <button
                  className="pp-chip"
                  aria-pressed={update}
                  onClick={() => setMode("update")}
                >
                  Cập nhật theo mã
                </button>
                <button
                  className="pp-chip"
                  aria-pressed={both}
                  onClick={() => setMode("both")}
                >
                  Thêm mới và cập nhật
                </button>
              </div>
            </>
          )}
          <p>
            {title} · XLSX hoặc CSV · Tối đa 10 MB và 500 dòng dữ liệu. Mã và
            điện thoại nên để dạng văn bản để giữ số 0 đầu.
          </p>
          <p>
            {topic
              ? "Dùng đúng mẫu theo nghiệp vụ. Ngày dạng 31/12/2026."
              : both
                ? "Hồ sơ mới cần đầy đủ thông tin nhận việc. Mã đã có chỉ cập nhật liên hệ, ứng tuyển, ngày sinh và trường bổ sung. Ô trống giữ nguyên."
                : update
                  ? "Dùng tệp Xuất để cập nhật. Chỉ cập nhật liên hệ, ngày sinh, thông tin ứng tuyển và trường bổ sung. Ô trống giữ nguyên dữ liệu cũ."
                  : "Nhập nhân viên vào hàng chờ tiếp nhận. Thiếu ca được lưu để xếp sau. Vị trí và chức danh cần ít nhất một trường."}
          </p>
          {source === "org" && (
            <p className="pp-info">
              Cơ cấu chỉ áp dụng với nhân viên mới. Để đổi đơn vị của người đang
              làm việc, dùng{" "}
              <button
                type="button"
                className="pp-link"
                onClick={() => go({ tab: "changes", excel: "changes" })}
              >
                Nhập quyết định điều chuyển
              </button>
              .
            </p>
          )}
          <label
            className="pp-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void load(e.dataTransfer.files[0]);
            }}
          >
            <ReceiveSheet read={load} />
            <UploadCloud size={36} />
            <b>Kéo thả hoặc chọn tệp Excel, CSV</b>
            <input
              type="file"
              accept=".xlsx,.csv"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void load(file);
              }}
            />
          </label>
          {!topic && (
            <label className="pp-check">
              <input
                type="checkbox"
                checked={simple}
                onChange={(e) => setSimple(e.target.checked)}
              />
              Mẫu rút gọn
            </label>
          )}
          <button
            className="ts-btn"
            onClick={() =>
              download("Mau-" + templateName + (update ? "-cap-nhat" : ""), [
                example.map((f) => f.label),
                example.map((f) =>
                  f.key === "id" && (topic || update) ? exampleId : f.example,
                ),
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
                  const numbers: number[] = [];
                  const rows = parseText(paste, numbers);
                  if (rows.length < 2 || rows.length > 501) {
                    fail("Dán tiêu đề và từ 1 đến 500 dòng dữ liệu.");
                    return;
                  }
                  openSheets([{ name: "Bảng", rows }], [numbers]);
                } catch {
                  fail("Không đọc được bảng.");
                }
              }}
            >
              Đọc bảng
            </button>
          </details>
          <UploadBundle topic={topic} />
          <h3>Lịch sử nhập</h3>
          {d.events
            .filter((x) =>
              [
                "Nhập hồ sơ",
                "Cập nhật từ Excel",
                "Nhập và cập nhật Excel",
                "Lưu nháp Excel",
                "Áp dụng lô Excel",
              ].includes(x.action),
            )
            .map((x, i) => (
              <div key={i} className="pp-line">
                {x.details}
                <span>{new Date(x.at).toLocaleString("vi-VN")}</span>
              </div>
            ))}
        </>
      )}
      {step === 1 && !options && (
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
            <label>
              Dòng tiêu đề{" "}
              <select
                aria-label="Dòng tiêu đề"
                value={offset}
                onChange={(e) => pick(sheets, index, Number(e.target.value))}
              >
                {sheets[index].rows.slice(0, -1).map((_, i) => (
                  <option key={i} value={i}>
                    {lines[index]?.[i] ?? i + 1}
                  </option>
                ))}
              </select>
            </label>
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
            <button
              className="ts-btn"
              onClick={() => {
                map(guessed);
                acceptSkip(false);
              }}
            >
              Tự động ghép cột
            </button>
          </div>
          <div className="pp-info">
            <b>
              {modeText} · Đã ghép {new Set(used).size}/{heads.length} cột nguồn
            </b>
            {choices.some((ids) => ids.length > 1) && (
              <p role="status">
                Có cột cùng nghĩa. Chọn một cột để dùng cho mỗi trường, các cột
                cùng nghĩa còn lại sẽ được bỏ qua.
              </p>
            )}
            {omitted.length > 0 && (
              <p>
                Đã bỏ theo lựa chọn ·{" "}
                {omitted
                  .map((i) => heads[i] + " (cột " + (i + 1) + ")")
                  .join(", ")}
              </p>
            )}
            {proposed.length > 0 && (
              <section className="pq-hint">
                <b>Gợi ý ghép cột gần đúng</b>
                {proposed.map(({ h, i, target }) => (
                  <p key={i}>
                    <button
                      className="pp-link"
                      onClick={() => {
                        map(
                          mapping.map((col, idx) => (idx === target ? i : col)),
                        );
                        acceptSkip(false);
                      }}
                    >
                      Ghép “{h}” → {list[target].label}
                    </button>
                  </p>
                ))}
              </section>
            )}
            {unmapped.length > 0 && (
              <div className="pi-skip">
                <p>
                  Chưa dùng {unmapped.length} cột ·{" "}
                  {unmapped
                    .map(
                      ({ h, i }) =>
                        (h || "Cột " + (i + 1)) +
                        (restrictedHeader(h) ? " (hạn chế)" : ""),
                    )
                    .join(", ")}
                </p>
                <small>
                  Cột hạn chế không được nhập trên bản thử. Hãy ghép các cột còn
                  thiếu hoặc xác nhận bỏ qua.
                </small>
                <label className="pp-check">
                  <input
                    type="checkbox"
                    checked={ack}
                    onChange={(e) => acceptSkip(e.target.checked)}
                  />
                  Tôi đồng ý bỏ qua các cột trên
                </label>
              </div>
            )}
            {!topic && !update && !has("title") && !has("position") && (
              <p>Cần ghép chức danh hoặc vị trí công việc.</p>
            )}
            {update && used.length < 2 && (
              <p>Cần mã nhân viên và ít nhất một cột cập nhật.</p>
            )}
          </div>
          <div className="pp-scroll">
            <table>
              <thead>
                <tr>
                  <th>Trường hồ sơ (* bắt buộc)</th>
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
                        <td className="pp-map-label">
                          {f.label}
                          {!f.optional && " *"}
                          {!topic && valid && (
                            <CatalogAdd
                              field={f}
                              values={values.map((v) => v[f.key])}
                            />
                          )}
                        </td>
                        <td>
                          <select
                            aria-label={f.label}
                            aria-invalid={(!valid && !f.optional) || duplicate}
                            value={mapping[i]}
                            onChange={(e) => {
                              acceptSkip(false);
                              map(
                                mapping.map((k, j) =>
                                  i === j ? Number(e.target.value) : k,
                                ),
                              );
                            }}
                          >
                            <option value={-1}>Chọn cột…</option>
                            {heads.map((h, j) => (
                              <option
                                key={j}
                                value={j}
                                disabled={restrictedHeader(h)}
                              >
                                {h || "Cột " + (j + 1)}
                                {choices[i].length > 1 && choices[i].includes(j)
                                  ? " · Dùng cột " + (j + 1)
                                  : ""}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td data-column="Xem trước">
                          {values[0]?.[f.key] || "—"}
                        </td>
                        <td>
                          <span
                            className={
                              "pp-badge " +
                              (valid && !duplicate
                                ? "good"
                                : !valid && f.optional
                                  ? ""
                                  : "warn")
                            }
                          >
                            {duplicate
                              ? "Trùng cột"
                              : !valid
                                ? f.optional
                                  ? "Tùy chọn"
                                  : "Chưa ghép"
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
                if (
                  heads.some(
                    (h) =>
                      restrictedHeader(h) ||
                      guess([normalizeHeader(h)]).every((k) => k < 0),
                  )
                ) {
                  message(
                    "Để bảo vệ dữ liệu, chỉ lưu cấu hình với tiêu đề cột chuẩn.",
                  );
                  return;
                }
                if (choices.some((ids) => ids.length > 1)) {
                  message(
                    "Có cột cùng nghĩa. Hãy chọn lại cột khi nhập tệp sau.",
                  );
                  return;
                }
                try {
                  localStorage.setItem(key, JSON.stringify(mapping));
                  localStorage.setItem(
                    key + ".head",
                    JSON.stringify(heads.map(fold)),
                  );
                  message("Đã lưu ghép cột");
                } catch {
                  fail("Không thể lưu ghép cột trong trình duyệt này.");
                }
              }}
            >
              Lưu ghép cột
            </button>
            <button
              disabled={!validMap}
              className="ts-btn ts-main"
              onClick={() => {
                changeResult("all");
                skip([]);
                if (params.has("excel")) setOptions(true);
                else set(2);
              }}
            >
              {params.has("excel") ? "Tiếp theo" : "Kiểm tra dữ liệu"}
            </button>
          </div>
        </>
      )}
      {options && step === 1 && (
        <section className="pp-box">
          <h3>
            {modeText} · {values.length} dòng
          </h3>
          <p>
            {topic
              ? "Lưu nháp trước khi áp dụng. Kiểm tra đúng mã và thứ tự ngày hiệu lực."
              : "Đối chiếu theo mã nhân viên. Ô trống giữ nguyên dữ liệu cũ. Mã lặp trong tệp phải xử lý trước."}
          </p>
          {!topic && (
            <div className="pp-bar">
              <label>
                Cách nhập
                <select
                  value={mode}
                  onChange={(e) => {
                    const m = e.target.value as typeof mode;
                    setMode(m);
                    map(
                      guessMapping(
                        intakeFields(book, today, m === "update"),
                        heads,
                      ),
                    );
                    acceptSkip(false);
                    setOptions(false);
                    message("Đã đổi chế độ. Vui lòng kiểm tra lại ghép cột.");
                  }}
                >
                  <option value="create">Chỉ thêm mới</option>
                  <option value="update">Chỉ cập nhật</option>
                  <option value="both">Thêm mới và cập nhật</option>
                </select>
              </label>
            </div>
          )}
          {both && (
            <p>
              {changes.filter(Boolean).length} mã đã có. Thông tin nhận việc và
              cơ cấu của những mã này được giữ nguyên.
            </p>
          )}
          {unmapped.length > 0 && (
            <p>Đã xác nhận bỏ qua {unmapped.length} cột.</p>
          )}
          <button
            className="ts-btn ts-main"
            disabled={!validMap}
            onClick={() => {
              setOptions(false);
              set(2);
            }}
          >
            Kiểm tra dữ liệu
          </button>
        </section>
      )}
      {step === 2 && (
        <>
          <p className="pp-info">
            {topic
              ? "Lưu nháp để xem lại và xác nhận."
              : both
                ? "Mã có sẵn chỉ cập nhật trường cho phép. Ô trống giữ nguyên."
                : update
                  ? "Cập nhật theo mã · Ô trống giữ nguyên. Giá trị trước khi sửa hiện dưới mỗi ô thay đổi."
                  : "Thêm mới · Hồ sơ thiếu ca chờ phân ca."}{" "}
            {unmapped.length > 0 &&
              "Đã loại " + unmapped.length + " cột theo xác nhận."}
          </p>
          {!topic && missingBranch > 0 && (
            <p className="pp-info" role="status">
              {missingBranch} hồ sơ mới chưa có chi nhánh. Sau khi lưu, chi
              nhánh là “Chưa xác định”. Mở “Sửa hồ sơ” để bổ sung chi nhánh.
              Để phân công quản lý, chọn “Ghi nhận quyết định”.
            </p>
          )}
          {warnings.length > 0 && (
            <details className="pq-hint">
              <summary>
                {warnings.length} dòng trùng điện thoại · kiểm tra trước khi lưu
              </summary>
              {warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </details>
          )}
          {revokes.length > 0 && (
            <div className="pq-hint" role="alert">
              Sẽ thu hồi email cơ quan của {revokes.map((r) => r.id).join(", ")}
              . Mã được chuyển sang hàng chờ VinaKIN ID. Kiểm tra trước khi xác
              nhận.
            </div>
          )}
          <div className="pp-bar">
            <b>
              {data.length} dòng · {ok.filter(Boolean).length} hợp lệ ·{" "}
              {ok.filter((x) => !x).length} lỗi ·{" "}
              {ok.filter(Boolean).length - good.length} bỏ qua · {good.length}{" "}
              {topic
                ? "dòng nháp"
                : both
                  ? "dòng gồm " +
                    (good.length - changed) +
                    " thêm mới, " +
                    changed +
                    " cập nhật"
                  : update
                    ? "cập nhật"
                    : "thêm mới"}
            </b>
            {(errors.length > 0 || result === "error") && (
              <button
                type="button"
                className="ts-btn"
                aria-pressed={result === "error"}
                onClick={() =>
                  changeResult(result === "error" ? "all" : "error")
                }
              >
                {result === "error" ? "Xem tất cả dòng" : "Chỉ xem dòng lỗi"}
              </button>
            )}
            {errors.length > 0 && (
              <button type="button" className="ts-btn" onClick={findIssue}>
                Đến ô lỗi
              </button>
            )}
            <button
              className="ts-btn"
              disabled={ok.every(Boolean)}
              onClick={() =>
                download("Kiem-tra-ho-so", [
                  ["Dòng", "Trường", "Lỗi"],
                  ...issues.flatMap((err, i) =>
                    Object.entries(err).map(([k, v]) => [
                      String(lineOf(i)),
                      list.find((f) => f.key === k)?.label ?? k,
                      v,
                    ]),
                  ),
                ])
              }
            >
              Tải bảng lỗi
            </button>
            <select
              aria-label="Lọc kết quả nhập"
              value={result}
              onChange={(e) => {
                changeResult(e.target.value);
              }}
            >
              <option value="all">Tất cả dòng</option>
              {!update && (
                <option value="new">{topic ? "Hợp lệ" : "Thêm mới"}</option>
              )}
              {(update || both) && <option value="update">Cập nhật</option>}
              <option value="error">Dòng lỗi</option>
              <option value="skip">Bỏ qua</option>
            </select>
          </div>
          {result !== "all" && (
            <p className="pp-info" role="status">
              Xác nhận sẽ ghi cả các dòng hợp lệ đang chọn ngoài bộ lọc.{" "}
              {result === "error"
                ? "Các dòng vừa sửa được giữ đến khi đổi bộ lọc."
                : ""}
            </p>
          )}
          <div
            className={
              "pp-scroll pp-verify" +
              (used.length > 6 ? " pp-many-columns" : "")
            }
            ref={table}
          >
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
                  {list.map(
                    (f, i) =>
                      mapping[i] >= 0 && <th key={f.key}>{displayLabel(i)}</th>,
                  )}
                </tr>
              </thead>
              <tbody>
                {visible.slice(cursor * 20, cursor * 20 + 20).map((i) => {
                  const row = values[i];
                  const id = row.id.toUpperCase(),
                    prev = changes[i] ? d.profiles[id] : undefined;
                  const repeated =
                    row.phone &&
                    (Object.entries(d.profiles).some(
                      ([key, p]) =>
                        key !== id && p.details?.phone === phoneKey(row.phone),
                    ) ||
                      values.some(
                        (v, j) =>
                          i !== j && phoneKey(v.phone) === phoneKey(row.phone),
                      ));
                  return (
                    <tr key={i}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={"Chọn dòng " + lineOf(i)}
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
                      <td data-column="Dòng">
                        {lineOf(i)}
                        <small>
                          {!ok[i]
                            ? "Lỗi"
                            : ignored.includes(i)
                              ? "Bỏ qua"
                              : topic
                                ? "Nháp"
                                : changes[i]
                                  ? "Cập nhật"
                                  : "Thêm mới"}
                        </small>
                        {Object.entries(issues[i])
                          .filter(([k]) => !has(k))
                          .map(([k, msg]) => (
                            <small tabIndex={-1} key={k} className="ts-error">
                              {msg}
                            </small>
                          ))}
                      </td>
                      {list.map(
                        (f, col) =>
                          mapping[col] >= 0 && (
                            <td data-column={displayLabel(col)} key={f.key}>
                              <input
                                aria-label={
                                  displayLabel(col) + " dòng " + lineOf(i)
                                }
                                aria-invalid={!!issues[i][f.key]}
                                value={row[f.key]}
                                onChange={(e) =>
                                  correct(i, col, e.target.value)
                                }
                              />
                              {f.key === "phone" && repeated && (
                                <small className="pp-badge warn">
                                  Trùng số, kiểm tra lại
                                </small>
                              )}
                              {changes[i] &&
                                !updateKeys.has(f.key) &&
                                row[f.key] && (
                                  <small>Giữ nguyên hồ sơ cũ</small>
                                )}
                              {changes[i] &&
                                updateKeys.has(f.key) &&
                                f.key !== "id" &&
                                row[f.key] &&
                                row[f.key] !==
                                  (f.key === "birthday"
                                    ? prev?.birthday
                                    : (prev?.extra?.[f.key] ??
                                      prev?.details?.[f.key])) && (
                                  <small>
                                    Trước ·{" "}
                                    {(f.key === "birthday"
                                      ? prev?.birthday
                                      : (prev?.extra?.[f.key] ??
                                        prev?.details?.[f.key])) || "Chưa có"}
                                  </small>
                                )}
                              {issues[i][f.key] && (
                                <small className="ts-error">
                                  {issues[i][f.key]}
                                </small>
                              )}
                            </td>
                          ),
                      )}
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
              disabled={!cursor}
              onClick={() => jump(cursor - 1)}
            >
              Trước
            </button>
            {cursor + 1} / {maxPage} · {visible.length} dòng
            <button
              className="ts-btn"
              disabled={cursor + 1 >= maxPage}
              onClick={() => jump(cursor + 1)}
            >
              Sau
            </button>
            <span className="pp-grow" />
            <button
              className="ts-btn ts-main"
              disabled={saving || !good.length}
              onClick={async () => {
                if (savingNow.current) return;
                savingNow.current = true;
                setSaving(true);
                try {
                  if (
                    await save(
                      "",
                      topic
                        ? { kind: "stageBatch", topic, rows: good }
                        : { kind: "import", rows: good, mode },
                    )
                  ) {
                    if (topic) {
                      set(0);
                      type("");
                      map([]);
                      put([]);
                    }
                  }
                } finally {
                  savingNow.current = false;
                  setSaving(false);
                }
              }}
            >
              {topic
                ? "Lưu nháp"
                : both
                  ? "Xác nhận"
                  : update
                    ? "Xác nhận cập nhật"
                    : "Xác nhận nhập"}{" "}
              {good.length} dòng
            </button>
          </div>
        </>
      )}
      <div className="pp-bar">
        {step > 0 && (
          <button
            className="pp-link"
            onClick={() => {
              if (options) setOptions(false);
              else set(step - 1);
            }}
          >
            Quay lại
          </button>
        )}
        <button className="pp-link" onClick={exit}>
          Trở về
        </button>
      </div>
    </section>
  );
}
