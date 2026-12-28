import { useMemo, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import {
  maxFile,
  readSheets,
  writeXlsx,
} from "../../../shared/data/logic/sheet";
import { reconcile, type Entry } from "../logic/control";
import type { Context } from "../Center";
import { density, densityNames, displayGroups } from "../logic/grid-density";

export function TableDensity({ book, change, actor }: Context) {
  if (actor !== "admin") return null;
  return (
    <article>
      <h2>Mật độ bảng CRM Kinh doanh</h2>
      <p>
        Chọn khoảng cách dòng theo nhóm trên trình duyệt này. Nhân viên vẫn có
        thể sắp xếp cột riêng. Không thay đổi quyền đọc hoặc xuất hồ sơ.
      </p>
      {(["business", "board", "dealer"] as const).map((group) => (
        <label key={group} className="sc-row">
          {displayGroups[group]}
          <select
            value={book.gridDensities?.[group] ?? "normal"}
            aria-label={"Mật độ " + displayGroups[group]}
            onChange={(e) => {
              const next = density.parse(e.target.value);
              change(
                {
                  ...book,
                  gridDensities: { ...book.gridDensities, [group]: next },
                },
                "Mật độ bảng · " +
                  displayGroups[group] +
                  " · " +
                  densityNames[next],
              );
            }}
          >
            {density.options.map((i) => (
              <option key={i} value={i}>
                {densityNames[i]}
              </option>
            ))}
          </select>
        </label>
      ))}
    </article>
  );
}

function download(name: string, rows: string[][]) {
  const url = URL.createObjectURL(
    new Blob([writeXlsx([{ name: "Danh mục", rows }])], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const labels = ["Mã", "Tên", "Đơn vị"];
const cells = (r: Entry) => [r.code, r.name, r.unit];
export function Catalog(ctx: Context & { compact?: boolean }) {
  const { book, actor, compact, go, change } = ctx;
  const can = actor === "director" || actor === "admin";
  const [q, find] = useState("");
  const list = book.catalog.filter((x) =>
    cells(x).join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>

      {!compact && can && <Wizard {...ctx} />}
      <article>
        <h2>Danh mục mẫu · {book.catalog.length}</h2>
        <div className="sc-actions">
          <input
            placeholder="Tìm mã, tên, đơn vị"
            aria-label="Tìm mã"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
          {can && compact && (
            <button onClick={() => go("data")}>Nhập Excel</button>
          )}
          {actor === "director" && (
            <button
              onClick={() =>
                download("Danh-muc-mau", [labels, ...book.catalog.map(cells)])
              }
            >
              <Download size={15} />
              Sao lưu Excel
            </button>
          )}
        </div>
        {list.slice(0, 30).map((x) => (
          <div className="sc-row" key={x.code}>
            <span>
              {x.code} · {x.name}
              <small>{x.unit}</small>
            </span>
            {can && !["AL-A", "GL-B"].includes(x.code) && (
              <button
                onClick={() =>
                  change(
                    {
                      ...book,
                      catalog: book.catalog.filter((i) => i !== x),
                      trash: [x, ...book.trash],
                    },
                    "Chuyển vào thùng rác · " + x.code,
                  )
                }
              >
                Bỏ vào thùng rác
              </button>
            )}
          </div>
        ))}
        {list.length > 30 && <p>Hiển thị 30 kết quả đầu. Tìm mã để thu hẹp.</p>}
        {can && (
          <details>
            <summary>Thùng rác · {book.trash.length}</summary>
            {book.trash.map((x) => (
              <div key={x.code} className="sc-row">
                <span>
                  {x.code} · {x.name}
                </span>
                <button
                  disabled={book.catalog.length >= 5000}
                  onClick={() =>
                    change(
                      {
                        ...book,
                        catalog: [...book.catalog, x],
                        trash: book.trash.filter((i) => i !== x),
                      },
                      "Khôi phục · " + x.code,
                    )
                  }
                >
                  Khôi phục
                </button>
              </div>
            ))}
          </details>
        )}
        <p>
          Danh mục dành cho mô phỏng. Dữ liệu nghiệp vụ nhập tại phân hệ tương
          ứng.
        </p>
      </article>
    </>
  );
}
function Wizard({ book, actor, change }: Context) {
  const [rows, set] = useState<string[][]>([]),
    [cols, map] = useState([0, 1, 2]),
    [step, next] = useState(0),
    [error, warn] = useState(""),
    [page, show] = useState(0);
  const [done, finish] = useState(0);
  const [head, ...body] = rows;
  const result = useMemo(
    () =>
      reconcile(
        rows.slice(1).map((row) => ({
          code: row[cols[0]]?.trim() ?? "",
          name: row[cols[1]]?.trim() ?? "",
          unit: row[cols[2]]?.trim() ?? "",
        })),
        [...book.catalog, ...book.trash],
      ),
    [rows, cols, book],
  );
  const good = result.filter((x) => x.status === "Hợp lệ");
  const bad = result.filter((x) => x.status !== "Hợp lệ");
  async function read(file?: File) {
    if (!file) return;
    set([]);
    warn("");
    show(0);
    try {
      if (file.size > maxFile || !/[.](csv|xlsx)$/i.test(file.name))
        throw Error(
          "Chỉ nhận .xlsx hoặc .csv UTF-8 đến 10 MB. Hãy lưu .xls thành .xlsx.",
        );
      const sheets = await readSheets(file.name, await file.arrayBuffer());
      if (sheets.length !== 1)
        throw Error("Hãy tách một trang tính để kiểm tra đủ dữ liệu.");
      const data = sheets[0].rows;
      if (
        data.length < 2 ||
        data.length > 5001 ||
        data[0].length < 3 ||
        data[0].length > 100
      )
        throw Error("Cần 3–100 cột và 1–5.000 dòng.");
      set(data);
      map(labels.map((l, i) => (data[0].includes(l) ? data[0].indexOf(l) : i)));
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không đọc được tệp.");
    }
  }
  const full = book.catalog.length + book.trash.length + good.length > 5000;
  return (
    <article>
      <h2>
        <FileSpreadsheet size={20} /> Nhập danh mục Excel
      </h2>
      <div className="sc-steps">
        {["Tải tệp", "Ghép dữ liệu", "Kiểm duyệt", "Hoàn tất"].map(
          (label, i) => (
            <span key={i} aria-current={step === i ? "step" : undefined}>
              {i + 1} · {label}
            </span>
          ),
        )}
      </div>
      {step === 0 && (
        <>
          <p>
            Chỉ dùng danh mục giả định · .xlsx hoặc .csv UTF-8 · 10 MB · 5.000
            dòng
          </p>
          <div className="sc-actions">
            <button
              onClick={() =>
                download("Mau-danh-muc", [
                  labels,
                  ["PK-01", "Phụ kiện mẫu", "Bộ"],
                ])
              }
            >
              <Download size={15} />
              Tải mẫu
            </button>
            <input
              aria-label="Tệp danh mục"
              type="file"
              accept=".xlsx,.csv"
              onChange={(e) => void read(e.target.files?.[0])}
            />
          </div>
          {error && <p role="alert">{error}</p>}
        </>
      )}
      {step === 1 && (
        <div className="sc-fields">
          {labels.map((l, i) => (
            <label key={l}>
              {l}
              <select
                value={cols[i]}
                onChange={(e) =>
                  map(cols.map((c, j) => (i === j ? +e.target.value : c)))
                }
              >
                {head.map((c, j) => (
                  <option key={j} value={j}>
                    {j + 1} · {c}
                  </option>
                ))}
              </select>
              <small>{body[0][cols[i]]}</small>
            </label>
          ))}
        </div>
      )}
      {step === 2 && (
        <>
          <p>
            {good.length} hợp lệ · {bad.length} cần xem lại · Phụ trách{" "}
            {actorsLabel(actor)}
          </p>
          <div className="sc-table">
            <table>
              <thead>
                <tr>
                  <th>Dòng</th>
                  <th>Mã</th>
                  <th>Trước</th>
                  <th>Sau</th>
                  <th>Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {result
                  .slice(page * 25, page * 25 + 25)
                  .map(({ status, item, old }, i) => (
                    <tr key={i}>
                      <td>{page * 25 + i + 2}</td>
                      <td>{item.code}</td>
                      <td>{old ? old.name + " · " + old.unit : "—"}</td>
                      <td>
                        {item.name} · {item.unit}
                      </td>
                      <td>{status}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {result.length > 25 && (
            <div className="sc-actions">
              <button disabled={!page} onClick={() => show(page - 1)}>
                Trang trước
              </button>
              {page + 1}/{Math.ceil(result.length / 25)}
              <button
                disabled={(page + 1) * 25 >= result.length}
                onClick={() => show(page + 1)}
              >
                Trang sau
              </button>
            </div>
          )}
          {full && (
            <p className="sc-warn">Vượt 5.000 mã mẫu kể cả thùng rác.</p>
          )}
          {actor === "director" && bad.length > 0 && (
            <button
              onClick={() =>
                download("Kiem-duyet", [
                  [...labels, "Kết quả"],
                  ...bad.map((x) => [
                    ...cells(x.item).map((v) => v.slice(0, 200)),
                    x.status,
                  ]),
                ])
              }
            >
              Tải dòng cần xem lại
            </button>
          )}
        </>
      )}
      {step === 3 && (
        <p className="sc-ok">
          Đã ghi {done} mã mới vào danh mục thử. Có thể kiểm tra trong nhật ký.
        </p>
      )}
      <div className="sc-actions">
        {step > 0 && step < 3 && (
          <button onClick={() => next(step - 1)}>Quay lại</button>
        )}
        {step < 2 && (
          <button
            className="sc-primary"
            disabled={!rows.length || (step === 1 && new Set(cols).size !== 3)}
            onClick={() => next(step + 1)}
          >
            Tiếp theo
          </button>
        )}
        {step === 2 && (
          <button
            className="sc-primary"
            disabled={!good.length || full}
            onClick={() => {
              change(
                {
                  ...book,
                  catalog: [...book.catalog, ...good.map((x) => x.item)],
                },
                "Nhập danh mục · " +
                  good.length +
                  " mã mới, " +
                  bad.length +
                  " dòng tách riêng",
                undefined,
                () => {
                  finish(good.length);
                  next(3);
                },
              );
            }}
          >
            Xác nhận nhập {good.length} dòng
          </button>
        )}
        {step === 3 && (
          <button
            onClick={() => {
              next(0);
              set([]);
            }}
          >
            Nhập tệp khác
          </button>
        )}
      </div>
    </article>
  );
}
function actorsLabel(actor: string) {
  return actor === "director" ? "Giám đốc" : "Quản trị hệ thống";
}
