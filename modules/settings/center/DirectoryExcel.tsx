import { useState, useRef, useEffect } from "react";
import { Download, FileSpreadsheet, UploadCloud } from "lucide-react";
import {
  maxFile,
  readSheets,
  writeXlsx,
  type Sheet,
} from "../../../shared/data/logic/sheet";
import { labels, type Registry } from "../logic/registry";
import {
  columnsFor,
  editableSheet,
  headings,
  mapping,
  previewSheet,
  validateMap,
  type Batch,
  type Managed,
} from "../logic/directory";
import type { Context } from "../Center";
import { Editor } from "./Editor";

export function workbook(name: string, rows: string[][]) {
  const file = new Blob([writeXlsx([{ name: "Danh mục", rows }])], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function SheetButton({
  ctx,
  reg,
  kind,
}: {
  ctx: Context;
  reg: Registry;
  kind: Managed;
}) {
  const [show, set] = useState(false);
  if (!editableSheet(kind, ctx.actor)) return null;
  return (
    <>
      <button onClick={() => set(true)}>
        <FileSpreadsheet size={16} />
        Nhập Excel
      </button>
      {show && (
        <ImportDialog
          ctx={ctx}
          reg={reg}
          kind={kind}
          close={() => set(false)}
        />
      )}
    </>
  );
}
const steps = ["Tải tệp", "Ghép cột", "Kiểm tra", "Hoàn tất"];
function ImportDialog({
  ctx,
  reg,
  kind,
  close,
}: {
  ctx: Context;
  reg: Registry;
  kind: Managed;
  close: () => void;
}) {
  const [stage, step] = useState(0),
    [sheets, setSheets] = useState<Sheet[]>([]),
    [index, choose] = useState(0),
    [map, pair] = useState<string[]>([]),
    [error, warn] = useState(""),
    [busy, progress] = useState(""),
    [batch, plan] = useState<Batch>(),
    [update, modify] = useState(kind === "warehouse"),
    [current, filter] = useState(""),
    [page, turn] = useState(0),
    [initial] = useState(reg);
  const cancelled = useRef(false);
  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);
  const stale =
    reg.version !== initial.version ||
    reg.seq !== initial.seq ||
    JSON.stringify(reg.pending) !== JSON.stringify(initial.pending);
  const sheet = sheets[index],
    header = sheet?.rows[0] ?? [],
    keys = columnsFor(kind);
  const pick = (all: Sheet[], i: number) => {
    choose(i);
    pair(mapping(all[i].rows[0] ?? [], kind));
    plan(undefined);
    filter("");
    turn(0);
  };
  const load = async (file?: File) => {
    if (!file || busy) return;
    warn("");
    setSheets([]);
    plan(undefined);
    progress("Đang đọc tệp…");
    try {
      if (!/\.(csv|xlsx|xls)$/i.test(file.name))
        throw Error("Chọn .xlsx hoặc CSV UTF-8.");
      if (file.size > maxFile) throw Error("Dung lượng tối đa 10 MB.");
      const all = (
        await readSheets(file.name, await file.arrayBuffer())
      ).filter((v) => v.rows.length > 1);
      if (!all.length) throw Error("Chưa có bảng dữ liệu.");
      setSheets(all);
      pick(all, 0);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không đọc được tệp.");
    } finally {
      progress("");
    }
  };
  const next = async () => {
    if (busy) return;
    warn("");
    try {
      if (stage === 3) {
        close();
        return;
      }
      if (stale) throw Error("Danh mục vừa đổi. Đóng và kiểm tra lại.");
      if (stage === 0) {
        if (!sheet || sheet.rows.length > 5001 || header.length > 200)
          throw Error("Chọn bảng có tối đa 5.000 dòng và 200 cột.");
        step(1);
        return;
      }
      if (stage === 1) {
        validateMap(kind, map);
        progress("Đang kiểm tra…");
        const x = await previewSheet(
          initial,
          ctx.actor,
          kind,
          sheet.rows.slice(1),
          map,
          update,
          new Date().toISOString(),
          async (n) => {
            if (cancelled.current) throw Error("Đã hủy");
            progress("Đã kiểm " + n + " dòng…");
            await new Promise<void>((done) => setTimeout(done, 0));
          },
        );
        plan(x);
        step(2);
        filter("");
        turn(0);
        return;
      }
      if (!batch?.valid) throw Error("Không có dòng hợp lệ.");
      const now = new Date().toISOString();
      const next = {
        ...batch.next,
        history: batch.next.history?.map((h) =>
          h.version > reg.version ? { ...h, at: now } : h,
        ),
      };
      ctx.change(
        { ...ctx.book, registry: next },
        "Nhập Excel · " +
          labels[kind] +
          " · " +
          batch.valid +
          "/" +
          batch.rows.length +
          " dòng",
        undefined,
        () => step(3),
        warn,
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không nhập được tệp.");
    } finally {
      progress("");
    }
  };
  const list = batch?.rows.filter((r) => !current || r.state === current) ?? [];
  return (
    <Editor
      title={"Nhập Excel · " + labels[kind]}
      dirty={!!sheet && stage !== 3}
      close={close}
      submit={next}
      error={
        error ||
        busy ||
        (stale && stage !== 3
          ? "Danh mục đã thay đổi. Mở lại để đối chiếu."
          : "")
      }
      buttons={
        <>
          {stage > 0 && stage < 3 && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                warn("");
                step(stage - 1);
              }}
            >
              Quay lại
            </button>
          )}
          <button
            className="sc-primary"
            disabled={
              !!busy ||
              !sheet ||
              (stage === 2 && !batch?.valid) ||
              (stage !== 3 && stale)
            }
          >
            {
              [
                "Tiếp theo",
                "Kiểm tra dữ liệu",
                "Xác nhận nhập " + (batch?.valid ?? 0) + " dòng",
                "Về danh sách",
              ][stage]
            }
          </button>
        </>
      }
    >
      <div className="dc-steps">
        {steps.map((s, i) => (
          <b key={s} aria-current={stage === i ? "step" : undefined}>
            {i + 1}. {s}
          </b>
        ))}
      </div>
      {!stage && (
        <>
          <label
            className="dc-upload"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void load(e.dataTransfer.files[0]);
            }}
          >
            <UploadCloud size={28} />
            <b>Kéo thả hoặc chọn tệp dữ liệu mẫu</b>
            <small>
              .xlsx hoặc .csv UTF-8 · 10 MB · tối đa 5.000 dòng mỗi bảng
            </small>
            <input
              type="file"
              accept=".xlsx,.csv"
              disabled={!!busy}
              onChange={(e) => {
                void load(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {sheet && (
            <label>
              Trang tính
              <select
                value={index}
                onChange={(e) => pick(sheets, +e.target.value)}
              >
                {sheets.map((v, i) => (
                  <option key={i} value={i}>
                    {v.name} · {v.rows.length - 1} dòng
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="vk-tools">
            {[true, false].map((short) => (
              <button
                type="button"
                key={String(short)}
                onClick={() =>
                  workbook("Mau-" + kind + (short ? "-gon" : ""), [
                    keys
                      .filter(
                        (k) =>
                          !short ||
                          [
                            "id",
                            "name",
                            "parent",
                            "level",
                            "unit",
                            "address",
                          ].includes(k),
                      )
                      .map((k) => headings[k]),
                  ])
                }
              >
                <Download size={16} />
                Mẫu {short ? "rút gọn" : "đầy đủ"}
              </button>
            ))}
          </div>
          <p>
            Ô liên kết dùng mã. Đặt nhóm cha trước nhóm con. Để trống ô muốn giữ
            nguyên. Tệp .xls cần lưu lại thành .xlsx.
          </p>
        </>
      )}
      {stage === 1 && (
        <>
          <div className="vk-bar">
            <b>
              Đã ghép {map.filter(Boolean).length}/{header.length} cột
            </b>
            <label>
              <input
                type="checkbox"
                disabled={kind === "warehouse"}
                checked={update}
                onChange={(e) => modify(e.target.checked)}
              />{" "}
              Cập nhật mã đã có
            </label>
          </div>
          <p>
            {kind === "warehouse"
              ? "Chỉ cập nhật hai kho HN và HCM theo mã."
              : "Trùng mã trong tệp sẽ tách riêng tất cả dòng trùng."}{" "}
            Chỉ cột đã ghép mới được xử lý.
          </p>
          <div className="vk-scroll">
            <table className="vk-table">
              <thead>
                <tr>
                  <th>Cột tệp</th>
                  <th>Trường VinaKIN</th>
                  <th>Ví dụ</th>
                </tr>
              </thead>
              <tbody>
                {header.map((h, i) => (
                  <tr key={i}>
                    <th>{h || "Cột " + (i + 1)}</th>
                    <td>
                      <select
                        aria-label={"Ghép cột " + (i + 1)}
                        value={map[i]}
                        onChange={(e) =>
                          pair(
                            map.map((k, j) => (i === j ? e.target.value : k)),
                          )
                        }
                      >
                        <option value="">Bỏ qua</option>
                        {keys.map((k) => (
                          <option key={k} value={k}>
                            {headings[k]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{sheet.rows[1]?.[i]?.slice(0, 80)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {stage >= 2 && batch && (
        <>
          <h3>
            {stage === 2 ? "Chờ xác nhận" : "Đã cập nhật bản thử"} ·{" "}
            {batch.valid}/{batch.rows.length} dòng
          </h3>
          <div className="vk-tools">
            {["", "Thêm", "Sửa", "Trùng", "Lỗi", "Bỏ qua"].map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={current === k}
                onClick={() => {
                  filter(k);
                  turn(0);
                }}
              >
                {k || "Tất cả"} ·{" "}
                {batch.rows.filter((r) => !k || k === r.state).length}
              </button>
            ))}
          </div>
          <div className="vk-scroll">
            <table className="vk-table">
              <thead>
                <tr>
                  <th>Dòng</th>
                  <th>Mã · Tên</th>
                  <th>Kết quả</th>
                  <th>Trước → Sau hoặc lý do</th>
                </tr>
              </thead>
              <tbody>
                {list.slice(page * 25, page * 25 + 25).map((v) => (
                  <tr key={v.line}>
                    <th>{v.line}</th>
                    <td>
                      {v.id} · {v.name}
                    </td>
                    <td>{v.state}</td>
                    <td>{v.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="vk-tools">
            {list.length > 25 && (
              <>
                <button
                  type="button"
                  disabled={!page}
                  onClick={() => turn(page - 1)}
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={list.length <= 25 * (page + 1)}
                  onClick={() => turn(page + 1)}
                >
                  Sau
                </button>
              </>
            )}
            {stage === 3 && ctx.actor === "director" && (
              <button
                type="button"
                onClick={() =>
                  ctx.change(
                    ctx.book,
                    "Xuất phiếu nhập · " + labels[kind],
                    undefined,
                    () =>
                      workbook("Kiem-tra-" + kind, [
                        ["Dòng", "Mã", "Tên", "Kết quả", "Chi tiết"],
                        ...batch.rows.map((r) => [
                          String(r.line),
                          r.id,
                          r.name,
                          r.state,
                          r.message,
                        ]),
                      ]),
                    warn,
                  )
                }
              >
                Tải phiếu kiểm tra
              </button>
            )}
          </div>
          <p>Chỉ ghi dòng Thêm hoặc Sửa. Các dòng khác giữ nguyên.</p>
        </>
      )}
    </Editor>
  );
}
