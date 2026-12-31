import { ReceiveSheet } from "../../../../shared/ui/SheetDrop";
import { useState, useMemo, useRef } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  ChevronRight,
  Check,
  ArrowLeft,
  AlertCircle,
  X,
  FileWarning,
  ArrowRight,
} from "lucide-react";
import {
  type Lead,
  type Mapping,
  fields,
  guess,
  inspectRows,
  sample,
  mappingError,
  checkSheet,
  clean,
  crmReady,
  allowed,
  brands,
  categories,
  norm,
} from "./logic";
import {
  readSheets,
  type Sheet,
  maxFile,
  writeXlsx,
} from "../../../../shared/data/logic/sheet";
export function download(name: string, rows: string[][]) {
  const url = URL.createObjectURL(
    new Blob([writeXlsx([{ name: "Lead", rows }])], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name + ".xlsx";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export function Wizard({
  existing,
  onFinish,
  exit,
}: {
  existing: Lead[];
  onFinish: (l: Lead[], crm: boolean) => Promise<void>;
  exit: () => void;
}) {
  const [step, setStep] = useState(0),
    [sheets, setSheets] = useState<Sheet[]>([]),
    [sheet, setSheet] = useState(0);
  const [file, setFile] = useState(""),
    [error, setError] = useState(""),
    [load, setLoad] = useState(false);
  const [map, setMap] = useState<Mapping>([]),
    [incl, setIncl] = useState<boolean[]>([]),
    [choices, setChoice] = useState(new Map<string, string>()),
    [crm, setCRM] = useState(false);
  const [detail, setDetail] = useState(true),
    [confirm, setConfirm] = useState(false);
  const locked = useRef(false),
    rows = useMemo(() => sheets[sheet]?.rows ?? [], [sheets, sheet]),
    head = rows[0] ?? [];
  const change = (s: Sheet[], i: number, f: string) => {
    setSheets(s);
    setSheet(i);
    setFile(f);
    setChoice(new Map());
    setCRM(false);
    setError("");
    setStep(0);
    const m = guess(s[i]?.rows[0] ?? []);
    setMap(m);
    setIncl(m.map((x) => !!x));
    try {
      checkSheet(s[i]?.rows ?? []);
    } catch (e) {
      setError(String(e).replace(/^Error: /, ""));
    }
  };
  async function selectFile(f?: File) {
    if (!f || load) return;
    setLoad(true);
    setError("");
    setSheets([]);
    setFile("");
    setMap([]);
    setIncl([]);
    try {
      if (!/\.(xlsx|csv)$/i.test(f.name) || f.size > maxFile)
        throw Error("Chọn .xlsx hoặc .csv, tối đa 10 MB.");
      const s = await readSheets(f.name, await f.arrayBuffer());
      if (!s.length) throw Error("Không đọc được trang tính.");
      change(s, 0, f.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể đọc tệp này.");
    } finally {
      setLoad(false);
    }
  }
  const used = useMemo(
    () => map.map((v, i) => (incl[i] ? v : "")),
    [map, incl],
  );
  const issue =
    mappingError(used) ||
    (incl.some((v, i) => v && !map[i])
      ? "Có cột đã chọn nhưng chưa ghép. Ghép thuộc tính hoặc bỏ dấu chọn."
      : "");
  const products = useMemo(
    () =>
      Array.from(
        new Set(
          rows.slice(1).map((r) => clean(r[used.indexOf("interest")] || "")),
        ),
      ),
    [rows, used],
  );
  const result = useMemo(
    () =>
      step === 3
        ? inspectRows(rows, used, detail ? choices : new Map(), existing)
        : [],
    [step, rows, used, detail, choices, existing],
  );
  const good = result.filter((l) => !l.issues.length),
    bad = result.filter((l) => l.issues.length),
    next = good.filter(crmReady).length;
  const bail = () => (file ? setConfirm(true) : exit());
  const nextStep = () => {
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    if (good.length && !locked.current) {
      locked.current = true;
      void onFinish(good, crm).finally(() => {
        locked.current = false;
      });
    }
  };
  function demo(fail: boolean) {
    change(
      [{ name: "Lead", rows: sample(fail ? 300 : 6, fail) }],
      0,
      fail ? "300-dong-thieu-loai-hang.xlsx" : "6-lead-mau.xlsx",
    );
  }
  return (
    <dialog
      className="wizard"
      aria-labelledby="importTitle"
      onCancel={(e) => {
        e.preventDefault();
        bail();
      }}
    >
      <header className="row">
        <h2 id="importTitle">Nhập khẩu Lead</h2>
        <button className="icon" aria-label="Đóng nhập khẩu" onClick={bail}>
          <X />
        </button>
      </header>
      <div className="steps">
        {["Chọn tệp", "Ghép nối", "Tùy chọn", "Hoàn thành"].map((t, i) => (
          <div
            key={t}
            className={i < step ? "done" : i === step ? "active" : ""}
            aria-current={i === step ? "step" : undefined}
          >
            <b>{i < step ? <Check /> : i + 1}</b>
            {t}
          </div>
        ))}
      </div>
      <div key={step} className="wizmain">
        {step === 0 && (
          <div className="upload">
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                selectFile(e.dataTransfer.files[0]);
              }}
            >
                <ReceiveSheet read={selectFile} />
              <input
                type="file"
                aria-label="Chọn tệp XLSX hoặc CSV"
                disabled={load}
                accept=".xlsx,.csv"
                onChange={(e) => {
                  selectFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {file ? <FileSpreadsheet /> : <UploadCloud />}
              <strong>
                {load
                  ? "Đang đọc tệp…"
                  : file || "Thả tệp Excel hoặc CSV vào đây"}
              </strong>
              <span>{file ? "Chọn tệp khác" : "Chọn tệp trên máy"}</span>
              <small>
                {file
                  ? Math.max(0, rows.length - 1) + " dòng dữ liệu"
                  : "Tối đa 12.000 dòng • 10 MB • CSV dùng UTF-8"}
              </small>
            </label>
            {sheets.length > 1 && (
              <label>
                Trang tính
                <select
                  value={sheet}
                  onChange={(e) => change(sheets, Number(e.target.value), file)}
                >
                  {sheets.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {error && (
              <p role="alert" className="warn">
                {error}
              </p>
            )}
            <div className="tools center">
              <button onClick={() => download("Mau-Lead-VinaKIN", sample(1))}>
                <Download />
                Tải tệp mẫu
              </button>
              <button
                onClick={() =>
                  download("Danh-muc-VinaKIN", [
                    ["Loại hàng hóa", "Thương hiệu (độc lập)"],
                    ...categories.map((x, i) => [x, brands[i]]),
                  ])
                }
              >
                <Download />
                Tải danh mục
              </button>
            </div>
            <div className="note">
              Dòng đầu là tên cột. Cần loại hàng quan tâm và email hoặc điện
              thoại. Tệp chỉ được đọc trong trình duyệt. Dùng dữ liệu giả khi
              thử.
            </div>
            <div className="tools center">
              <button
                className="link"
                disabled={load}
                onClick={() => demo(false)}
              >
                Dùng 6 Lead mẫu
              </button>
              <button
                className="link"
                disabled={load}
                onClick={() => demo(true)}
              >
                <FileWarning />
                Thử 300 dòng lỗi
              </button>
            </div>
          </div>
        )}
        {step === 1 && (
          <>
            <div className={issue ? "warn" : "note"}>
              {issue ||
                "Đã ghép đủ cột bắt buộc. Kiểm tra dữ liệu mẫu và bỏ chọn những cột không cần nhập."}
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Chọn tất cả cột"
                        checked={incl.every(Boolean)}
                        onChange={(e) =>
                          setIncl(incl.map(() => e.target.checked))
                        }
                      />
                    </th>
                    <th>Cột trong tệp</th>
                    <th>Xem trước dữ liệu</th>
                    <th>Thuộc tính VinaKIN</th>
                    <th>Mã nội bộ</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {head.map((h, i) => (
                    <tr key={i}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={"Nhập cột " + (h || i + 1)}
                          checked={incl[i]}
                          onChange={(e) =>
                            setIncl(
                              incl.map((v, j) =>
                                i === j ? e.target.checked : v,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>{h || "Cột " + (i + 1)}</td>
                      <td>
                        {rows.slice(1, 4).map((r, k) => (
                          <small className="sample" key={k}>
                            {r[i] || "—"}
                          </small>
                        ))}
                      </td>
                      <td>
                        <select
                          aria-label={"Ghép " + (h || i + 1)}
                          value={map[i]}
                          onChange={(e) => {
                            const v =
                              fields.find(
                                (f) => f[0] === e.target.value,
                              )?.[0] ?? "";
                            setMap(map.map((x, j) => (j === i ? v : x)));
                            setIncl(incl.map((b, j) => i === j || b));
                          }}
                        >
                          <option value="">Chọn thuộc tính</option>
                          {fields.map((f) => (
                            <option value={f[0]} key={f[0]}>
                              {f[1]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {incl[i]
                          ? fields.find((f) => map[i] === f[0])?.[2] || "—"
                          : "—"}
                      </td>
                      <td>
                        <span className={"pill " + (used[i] ? "green" : "")}>
                          {!incl[i]
                            ? "Bỏ qua"
                            : !map[i]
                              ? "Chưa ghép"
                              : used.indexOf(map[i]) !== i
                                ? "Trùng"
                                : "Đã ghép"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h3>Loại hàng hóa quan tâm</h3>
            <p className="warn">
              Giá trị trống hoặc khác danh mục sẽ vào tệp lỗi. Chỉ ghép giá trị
              khi có thông tin xác nhận nhu cầu.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={detail}
                onChange={(e) => setDetail(e.target.checked)}
              />
              Ghép chi tiết loại hàng hóa quan tâm
            </label>
            {detail && (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Trong tệp</th>
                      <th>Danh mục VinaKIN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.slice(0, 200).map((v) => (
                      <tr key={v}>
                        <td>{v || "Trống"}</td>
                        <td>
                          {v ? (
                            <select
                              aria-label={"Loại hàng " + v}
                              value={
                                choices.get(v) ??
                                categories.find((c) => norm(c) === norm(v)) ??
                                ""
                              }
                              onChange={(e) =>
                                setChoice(
                                  new Map(choices).set(v, e.target.value),
                                )
                              }
                            >
                              <option value="">Chưa xác định</option>
                              {categories.map((x) => (
                                <option key={x}>{x}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="pill orange">
                              Bổ sung trong tệp gốc
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {products.length > 200 && (
                  <p>
                    Chỉ hiển thị 200 giá trị đầu. Loại chưa khớp cần sửa trong
                    tệp gốc.
                  </p>
                )}
              </div>
            )}
            <p className="muted">
              Giữ nguyên hồ sơ hiện có. Dòng trùng email hoặc số điện thoại được
              tách để rà soát. Quyền nhận Email cần cả đồng ý và mã căn cứ.
            </p>
          </>
        )}
        {step === 3 && (
          <>
            <div className="totals">
              {[
                ["Tổng số Lead", result.length],
                ["Hợp lệ", good.length],
                ["Lỗi hoặc trùng", bad.length],
                ["Đủ điều kiện Email", good.filter(allowed).length],
              ].map(([k, n]) => (
                <div key={k}>
                  {k}
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
            {!!bad.length && (
              <>
                <div className="row wrap">
                  <h3>Cần kiểm tra {bad.length} dòng</h3>
                  <button
                    onClick={() =>
                      download("Lead-can-sua", [
                        [...head, "Dòng dữ liệu", "Lý do"],
                        ...bad.map((l) => [
                          ...head.map((_, i) => rows[l.row - 1][i] ?? ""),
                          String(l.row),
                          l.issues.join(" • "),
                        ]),
                      ])
                    }
                  >
                    <Download />
                    Tải dòng lỗi
                  </button>
                </div>
                <div className="note">
                  {Array.from(new Set(bad.flatMap((r) => r.issues))).map(
                    (t) => (
                      <div key={t}>
                        {t} · {bad.filter((x) => x.issues.includes(t)).length}{" "}
                        dòng
                      </div>
                    ),
                  )}
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Dòng</th>
                        <th>Tên</th>
                        <th>Lý do • xem trước 10 dòng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bad.slice(0, 10).map((l) => (
                        <tr key={l.row}>
                          <td>{l.row}</td>
                          <td>{l.name || "—"}</td>
                          <td>{l.issues.join(" • ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {!good.length ? (
              <p className="warn">
                <AlertCircle />
                Chưa thể nhập. Tải dòng lỗi, sửa cột được báo rồi chọn lại tệp.
              </p>
            ) : (
              <p>Chỉ {good.length} dòng hợp lệ được thêm vào phiên này.</p>
            )}
            <label className="check">
              <input
                type="checkbox"
                disabled={!next}
                checked={crm && !!next}
                onChange={(e) => setCRM(e.target.checked)}
              />
              Đưa {next} Lead đủ thông tin vào hàng chờ phân công
            </label>
            <small>
              Bổ sung địa bàn trên từng hồ sơ để giao Sale. Không gửi ra kênh
              thật.
            </small>
          </>
        )}
      </div>
      <footer>
        {confirm ? (
          <>
            <b>Hủy lần nhập này?</b>
            <div className="tools">
              <button onClick={() => setConfirm(false)}>Tiếp tục sửa</button>
              <button className="primary" onClick={exit}>
                Hủy nhập
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="tools">
              {step > 0 && (
                <button
                  onClick={() => {
                    setStep(step - 1);
                    setCRM(false);
                  }}
                >
                  <ArrowLeft />
                  Quay lại
                </button>
              )}
              <button className="link" onClick={bail}>
                Hủy
              </button>
            </div>
            <button
              className="primary"
              disabled={
                load ||
                !file ||
                !!error ||
                (step === 1 && !!issue) ||
                (step === 3 && !good.length)
              }
              onClick={nextStep}
            >
              {step === 3 ? "Hoàn thành" : "Tiếp tục"}
              {step === 3 ? <ArrowRight /> : <ChevronRight />}
            </button>
          </>
        )}
      </footer>
    </dialog>
  );
}
