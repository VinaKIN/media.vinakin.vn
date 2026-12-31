import { ReceiveSheet } from "../../../shared/ui/SheetDrop";
import { useState } from "react";
import {
  readSheets,
  writeXlsx,
  maxFile,
} from "../../../shared/data/logic/sheet";
import {
  byStep,
  createTask,
  display,
  field,
  fold,
  must,
  options,
} from "./logic/board";
import { rows, fromRows, jsonRows, header } from "./logic/exchange";
import { Frame, exportsMenu, time, useDesk } from "./ui";
import { download, uid } from "./store";
function excel(name: string, data: string[][]) {
  download(
    name + ".xlsx",
    new Blob([writeXlsx([{ name: "Workflow", rows: data }])], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
}
const schema = [
  "Tên trường",
  "Loại",
  "Giai đoạn",
  "Bắt buộc",
  "Lựa chọn",
  "Gợi ý",
  "Hướng",
];
export function Exchange({ kind }: { kind: string }) {
  const { flow: f, jobs, filtered, close, save, go, user, notice } = useDesk();
  const [data, set] = useState<string[][]>([]),
    [loading, wait] = useState(false),
    [fields, pick] = useState(f.fields);
  const title =
    exportsMenu.find((x) => x[0] === kind)?.[1] ||
    (
      {
        fieldExcel: "Nhập trường từ Excel",
        json: "Excel sang JSON",
        readJson: "Nhập JSON",
      } as Record<string, string>
    )[kind];
  const selected = kind === "old" ? jobs.filter((j) => j.archived) : filtered;
  if (["export", "old", "tables", "times", "schema"].includes(kind)) {
    const out =
      kind === "schema"
        ? [
            schema,
            ...fields.map((x) => [
              x.name,
              x.type,
              byStep(f, x.step)?.name || "",
              x.required ? "Có" : "Không",
              x.options.join("|"),
              x.hint,
              x.out ? "Ra" : "Vào",
            ]),
          ]
        : kind === "times"
          ? [
              [
                "Mã",
                "Nhiệm vụ",
                "Từ",
                "Đến",
                "Thời điểm",
                "Thực hiện",
                "Quá hạn",
              ],
              ...selected.flatMap((j) =>
                j.log
                  .filter((l) => l.to)
                  .map((l) => [
                    j.id,
                    j.title,
                    byStep(f, l.from || "")?.name || "",
                    byStep(f, l.to!)?.name || "",
                    time(l.at),
                    display(l.by),
                    l.late ? "Có" : "Không",
                  ]),
              ),
            ]
          : rows({ ...f, fields }, selected, kind === "tables");
    return (
      <Frame
        title={title}
        submit="Tải Excel"
        onSave={() => {
          excel(title, out);
          close();
        }}
      >
        <p>{out.length - 1} dòng dữ liệu</p>
        {kind !== "times" && (
          <>
            <button
              type="button"
              onClick={() => pick(fields.length ? [] : f.fields)}
            >
              {fields.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
            {f.fields.map((x) => (
              <label key={x.id}>
                <input
                  type="checkbox"
                  checked={fields.includes(x)}
                  onChange={(e) =>
                    pick(
                      f.fields.filter((y) =>
                        y === x ? e.target.checked : fields.includes(y),
                      ),
                    )
                  }
                />
                {x.name}
              </label>
            ))}
          </>
        )}
      </Frame>
    );
  }
  if (!f.allowImport || f.closed)
    return (
      <Frame title={title}>
        Quy trình đang đóng hoặc chưa cho phép nhập dữ liệu.
      </Frame>
    );
  const meta = kind === "fieldExcel",
    convert = kind === "json";
  const template = meta
    ? [schema]
    : [[...header, ...f.fields.map((x) => x.name)]];
  async function load(file: File) {
    set([]);
    wait(true);
    notice("");
    try {
      must(file.size <= maxFile, "Tệp vượt 10 MB");
      const sheet =
        kind === "readJson"
          ? jsonRows(await file.text())
          : (await readSheets(file.name, await file.arrayBuffer(), true))[0]
              ?.rows;
      must(
        sheet?.length > 1 && sheet.length <= 2001,
        "Chọn tệp có từ 1 đến 2.000 dòng, có tiêu đề",
      );
      const names = sheet[0].map(fold);
      must(
        new Set(names).size === names.length && !names.includes(""),
        "Tên cột trùng hoặc trống",
      );
      if (meta)
        must(
          schema.every((n, i) => sheet[0][i] === n),
          "Dùng đúng mẫu trường",
        );
      else if (!convert) fromRows(f, sheet, kind);
      set(sheet);
    } catch (e) {
      notice((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function submit() {
    if (!data.length || loading) {
      notice("Chọn tệp hợp lệ");
      return;
    }
    if (convert) {
      download(
        "workflow.json",
        new Blob(
          [
            JSON.stringify(
              data
                .slice(1)
                .map((r) =>
                  Object.fromEntries(data[0].map((k, i) => [k, r[i] || ""])),
                ),
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      close();
      return;
    }
    save(
      meta ? "Đã thêm trường" : "Đã nhập vào danh sách nháp",
      (flow) => {
        if (meta) {
          for (const [name, type, stage, req, values, hint, out] of data.slice(
            1,
          )) {
            const s = flow.stages.find((v) => v.name === stage);
            must(
              name?.trim() &&
                !flow.fields.some((x) => fold(x.name) === fold(name)) &&
                options.slice(0, 14).includes(type) &&
                (!stage || s) &&
                !(out === "Ra" && !s),
              "Kiểm tra tên, kiểu và giai đoạn · " + name,
            );
            const optionsList = values?.split("|").filter(Boolean) || [];
            must(
              !type.startsWith("Chọn") || optionsList.length,
              "Thiếu lựa chọn · " + name,
            );
            flow.fields.push({
              ...field(uid(), name, s?.id, type, req === "Có", optionsList),
              hint: hint || "",
              out: out === "Ra",
            });
          }
          return;
        }
        const records = fromRows(flow, data, kind);
        for (const r of records) {
          must(
            !flow.tasks.some(
              (t) =>
                !t.removed &&
                fold(t.title) === fold(r.title) &&
                t.draft &&
                JSON.stringify(t.data) === JSON.stringify(r.data) &&
                JSON.stringify(t.lines) === JSON.stringify(r.lines),
            ),
            "Trùng bản nháp · " + r.title,
          );
          flow.tasks.push({
            ...createTask(flow, r.title, user, Date.now(), r.data, true),
            ...r,
          });
        }
      },
      () => go({ pane: meta ? "fields" : "draft", job: "", term: "" }),
    );
  }
  return (
    <Frame
      large
      title={title}
      submit={meta ? "Thêm trường" : convert ? "Tải JSON" : "Nhập vào nháp"}
      onSave={submit}
    >
      <p>
        Đọc trang tính đầu tiên · Tối đa 10 MB · 2.000 dòng. Chỉ dùng dữ liệu
        giả định.
      </p>
      {!meta && !convert && (
        <p>
          Nhập theo tên cột. Giai đoạn, người nhận và tệp đính kèm được xác nhận
          lại khi tạo nhiệm vụ.
        </p>
      )}
      {!convert && kind !== "readJson" && (
        <button type="button" onClick={() => excel("Mẫu " + title, template)}>
          Tải mẫu Excel
        </button>
      )}
      {kind === "import" && <ReceiveSheet read={load} />}
      <input
        type="file"
        disabled={loading}
        accept={kind === "readJson" ? ".json" : ".xlsx,.csv"}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void load(file);
          e.target.value = "";
        }}
      />
      {loading
        ? "Đang kiểm tra…"
        : data.length > 0 && (
            <>
              <h3>
                {data.length - 1} dòng{" "}
                {!meta && !convert
                  ? " · " + fromRows(f, data, kind).length + " nhiệm vụ"
                  : ""}
              </h3>
              <div className="bp-grid">
                <table>
                  <tbody>
                    {data.slice(0, 8).map((r, i) => (
                      <tr key={i}>
                        {r.map((v, k) => (
                          <td key={k}>{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
    </Frame>
  );
}
