import { readDraft } from "./Assist";
import { useState, useEffect } from "react";
import { FileSpreadsheet, Paperclip, Download } from "lucide-react";
import { businessFields, topicTitles } from "../logic/operations";
import { type Attachment, type Topic } from "../logic/people-data";
import { metadata } from "../logic/attachments";
import { useDesk } from "./Desk";
import { download } from "../Forms";
import { readSheets, maxFile } from "../../../shared/data/logic/sheet";
export function ExcelAction({ topic }: { topic: string }) {
  const { editor, go, d } = useDesk();
  const count = d.batches?.filter(
    (x) => x.topic === topic && x.status === "Nháp",
  ).length;
  return editor ? (
    <button className="ts-btn" onClick={() => go({ excel: topic })}>
      <FileSpreadsheet size={16} />
      Nhập Excel{count ? " · " + count + " nháp" : ""}
    </button>
  ) : null;
}
export function BatchList({ topic }: { topic: Topic }) {
  const { d, today, save } = useDesk();
  const batch =
    d.batches?.filter((x) => x.topic === topic && x.status === "Nháp") ?? [];
  const fields = businessFields(topic, today);
  const [confirm, set] = useState(0);
  return batch.map((x) => (
    <details className="px-batch" key={x.batch}>
      <summary>
        Lô nháp {x.batch} · {x.rows.length} dòng · Xem và áp dụng
      </summary>
      <div className="pp-scroll">
        <table>
          <thead>
            <tr>
              {fields.map((f) => (
                <th key={f.key}>{f.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {x.rows.map((row, i) => (
              <tr key={i}>
                {fields.map((f) => (
                  <td key={f.key}>{row[f.key] || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pp-bar">
        <button
          className="ts-btn ts-main"
          onClick={() => void save("", { kind: "applyBatch", batch: x.batch })}
        >
          Xác nhận áp dụng {x.rows.length} dòng
        </button>
        {confirm === x.batch ? (
          <>
            <span>
              Hủy lô nháp {x.batch} gồm {x.rows.length} dòng?
            </span>
            <button
              className="ts-btn"
              onClick={() =>
                void save("", { kind: "cancelBatch", batch: x.batch })
              }
            >
              Xác nhận hủy nháp
            </button>
            <button className="pp-link" onClick={() => set(0)}>
              Giữ lại
            </button>
          </>
        ) : (
          <button className="pp-link" onClick={() => set(x.batch)}>
            Hủy lô nháp
          </button>
        )}
      </div>
    </details>
  ));
}
export function access<T>(
  write: boolean,
  perform: (store: IDBObjectStore) => () => T,
) {
  return new Promise<T>((resolve, reject) => {
    const request = indexedDB.open("vk.people.files.1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = () => reject();
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("files", write ? "readwrite" : "readonly");
      tx.onabort = () => {
        db.close();
        reject();
      };
      try {
        const done = perform(tx.objectStore("files"));
        tx.oncomplete = () => {
          db.close();
          resolve(done());
        };
      } catch {
        tx.abort();
      }
    };
  });
}
export function DownloadFile({
  file,
  id,
  index,
  version,
}: {
  file: Attachment;
  id: string;
  index: number;
  version: number;
}) {
  const { save, message } = useDesk();
  const [preview, show] = useState<{ url?: string; text?: string }>();
  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  async function read(view = false) {
    try {
      const blob = await access<Blob>(false, (store) => {
        const req = store.get(file.key);
        return () => req.result;
      });
      if (!blob) throw Error();
      const name = "Tai-lieu-v" + (version + 1) + "." + file.ext;
      if ((await metadata(new File([blob], name))).digest !== file.digest)
        throw Error();
      if (!(await save(id, { kind: "readFile", index, version }))) return;
      if (view) {
        if (file.ext === "docx" || file.ext === "xlsx") {
          show({
            text:
              (await readDraft(new File([blob], name))).slice(0, 26000) ||
              "Tệp không có văn bản để hiển thị.",
          });
        } else {
          const mime =
            file.ext === "pdf"
              ? "application/pdf"
              : file.ext === "png"
                ? "image/png"
                : "image/jpeg";
          show({ url: URL.createObjectURL(blob.slice(0, blob.size, mime)) });
        }
        return;
      }
      const a = document.createElement("a");
      a.download = name;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      message("Tệp không còn trên trình duyệt này hoặc đã thay đổi.");
    }
  }
  return (
    <div className="pp-all">
      <button className="pp-link" onClick={() => void read()}>
        <Download size={14} /> Bản {version + 1} · {file.ext.toUpperCase()} ·{" "}
        {Math.ceil(file.size / 1024)} KB
      </button>
      <button
        className="pp-link"
        type="button"
        onClick={() => (preview ? show(undefined) : void read(true))}
      >
        {preview ? "Đóng bản xem" : "Xem trước"} · v{version + 1}
      </button>
      {preview &&
        (preview.text ? (
          <>
            <small>
              Trích văn bản · tối đa 26.000 ký tự, Excel chỉ xem trang đầu
            </small>
            <pre className="pq-preview">{preview.text}</pre>
          </>
        ) : file.ext === "pdf" ? (
          <iframe
            className="pq-preview"
            title="Bản xem PDF"
            src={preview.url}
          />
        ) : (
          <picture>
            <img alt="Ảnh tài liệu" className="pq-preview" src={preview.url} />
          </picture>
        ))}
    </div>
  );
}
type Part = { id: string; item: string; file: File };
export function UploadBundle({
  topic,
  id,
  item,
}: {
  topic?: Topic;
  id?: string;
  item?: string;
}) {
  const { rows, d, save, editor } = useDesk();
  const [files, set] = useState<Part[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [show, toggle] = useState(false);
  const single = !!id,
    defaultItem = item ?? (topic ? topicTitles[topic] : "Hồ sơ tiếp nhận");
  const docs = Array.from(
    new Set([defaultItem, ...d.docs, ...Object.values(topicTitles)]),
  );
  function choose(list: File[]) {
    fail("");
    if (single && list.length !== 1) {
      fail("Mỗi yêu cầu nhận một tệp mỗi lần.");
      return;
    }
    if (!list.length || list.length > 500) {
      fail("Chọn từ 1 đến 500 tệp.");
      return;
    }
    set(
      list.map((file) => ({
        file,
        id: id ?? file.name.split("__")[0].toUpperCase().trim(),
        item: defaultItem,
      })),
    );
  }
  async function match(manifest: File) {
    try {
      if (manifest.size > maxFile) throw Error();
      const [sheet] = await readSheets(
        manifest.name,
        await manifest.arrayBuffer(),
      );
      const data = sheet.rows.slice(
        sheet.rows[0]?.[0] === "Dữ liệu giả định" ? 2 : 1,
      );
      if (
        data.length !== files.length ||
        new Set(data.map((r) => r[0])).size !== data.length
      )
        throw Error();
      const result = files.map(({ file }) => {
        const match = data.find((r) => r[0] === file.name);
        if (!match || !docs.includes(match[2])) throw Error();
        return { file, id: match[1].trim().toUpperCase(), item: match[2] };
      });
      set(result);
      fail("");
    } catch {
      fail(
        "Bảng kê cần mỗi tệp đúng một dòng, đúng tên tệp, mã nhân viên và loại tài liệu.",
      );
    }
  }
  function issue(p: Part) {
    if (!rows.some((r) => r.id === p.id)) return "Sai mã nhân viên";
    if (files.some((x) => x !== p && x.id === p.id && x.item === p.item))
      return "Trùng người và loại tệp";
    if (!p.file.size || p.file.size > maxFile) return "Kiểm tra dung lượng";
    return "";
  }
  async function submit() {
    if (busy || !files.length || files.some(issue)) return;
    wait(true);
    fail("");
    const payload: { id: string; item: string; file: Attachment }[] = [];
    try {
      for (const x of files)
        payload.push({ id: x.id, item: x.item, file: await metadata(x.file) });
      await access(true, (store) => {
        payload.forEach((x, i) =>
          store.add(new Blob([files[i].file]), x.file.key),
        );
        return () => true;
      });
      if (!(await save(id ?? "", { kind: "upload", files: payload }))) {
        await access(true, (store) => {
          payload.forEach((x) => store.delete(x.file.key));
          return () => true;
        });
        fail("Chưa lưu. Kiểm tra yêu cầu đang chờ, tệp bị lặp và quyền.");
      } else {
        set([]);
        toggle(false);
      }
    } catch (e) {
      fail(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Không lưu được tệp. Kiểm tra dung lượng và quyền lưu của trình duyệt.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="px-upload">
      <button type="button" className="pp-link" onClick={() => toggle(!show)}>
        <Paperclip size={16} />
        {single ? "Nộp bản mới" : "Ghép tài liệu hàng loạt"}
      </button>
      {show && (
        <fieldset disabled={busy}>
          <p>
            Chỉ dùng tệp giả định · PDF, DOCX, XLSX, JPG, PNG · 10 MB mỗi tệp.
            Tệp lưu trong trình duyệt này, chưa quét mã độc.
          </p>
          {!single && (
            <small>
              Dùng tên MãNV__TaiLieu.pdf hoặc chọn tệp rồi nhập bảng kê. Kiểm
              tra mã và loại trước khi nộp.
            </small>
          )}
          <label
            className="pq-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!busy) choose(Array.from(e.dataTransfer.files));
            }}
          >
            Chọn tài liệu hoặc kéo thả vào đây
            <input
              type="file"
              multiple={!single}
              accept=".docx,.pdf,.xlsx,.jpg,.jpeg,.png"
              onChange={(e) => {
                choose(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
          {files.length > 0 && !single && (
            <div className="pp-bar">
              <button
                className="ts-btn"
                onClick={() =>
                  download("Bang-ke", [
                    ["Tên tệp", "Mã nhân viên", "Loại tài liệu"],
                    ...files.map((p) => [p.file.name, p.id, p.item]),
                  ])
                }
              >
                Tải bảng kê
              </button>
              <label>
                Đọc bảng kê
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void match(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          )}
          {files.map((p, i) => (
            <div className="pp-line" key={i}>
              <span>{p.file.name}</span>
              {editor && !single && (
                <>
                  <input
                    aria-label={"Mã nhân viên tệp " + (i + 1)}
                    value={p.id}
                    onChange={(e) =>
                      set(
                        files.map((x) =>
                          x === p
                            ? { ...x, id: e.target.value.trim().toUpperCase() }
                            : x,
                        ),
                      )
                    }
                  />
                  <select
                    aria-label={"Loại tài liệu " + (i + 1)}
                    value={p.item}
                    onChange={(e) =>
                      set(
                        files.map((x) =>
                          x === p ? { ...x, item: e.target.value } : x,
                        ),
                      )
                    }
                  >
                    {docs.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </>
              )}
              <small>{issue(p) || rows.find((r) => r.id === p.id)?.name}</small>
              <button
                className="pp-link"
                onClick={() => set(files.filter((x) => x !== p))}
              >
                Bỏ
              </button>
            </div>
          ))}
          {files.length > 0 && (
            <button
              className="ts-btn ts-main"
              disabled={files.some(issue)}
              onClick={() => void submit()}
            >
              {busy
                ? "Đang kiểm tra…"
                : "Xác nhận nộp " + files.length + " tệp"}
            </button>
          )}
          {error && (
            <p className="ts-error" role="alert">
              {error}
            </p>
          )}
        </fieldset>
      )}
    </section>
  );
}
