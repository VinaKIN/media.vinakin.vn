import { useState } from "react";
import { FileSearch, ImagePlus } from "lucide-react";
import {
  previewContent,
  contentItem,
  duplicateCheck,
  imageLimit,
  type Preview,
  type ContentItem,
} from "../editorial";
import { nameOf, type Ctx } from "./kit";
import { previewSeoFile, dayVN } from "../editorial";
import { readSheets, maxFile } from "../../../shared/data/logic/sheet";
import { download } from "./Reports";

const loggedIn = () =>
  sessionStorage.getItem("vk_static_login") === "1" ||
  localStorage.getItem("vk_static_login") === "1";
const kinds = { article: "Bài viết", image: "Hình ảnh", seo: "SEO" };
function PreviewInfo({ item }: { item: ContentItem }) {
  if (item.type === "image")
    return <img className="ed-thumb" src={item.url} alt={item.name} />;
  if (item.type === "seo")
    return (
      <small>
        {item.date} · {item.url} · {item.views} hiển thị · {item.clicks} nhấp
      </small>
    );
  return (
    <details>
      <summary>
        {item.channel} · {item.previous.status || "Chưa rõ trạng thái"} · Xem
        bài
      </summary>
      <p>{[item.topic, item.keyword].filter(Boolean).join(" · ")}</p>
      <p className="ed-copy">{item.body || "Chưa có nội dung"}</p>
      <small>
        {item.previous.scheduled &&
          "Lịch gốc " + item.previous.scheduled + " · "}
        {item.previous.reach} tiếp cận · {item.previous.clicks} nhấp
      </small>
    </details>
  );
}
export function ContentImport({ ctx }: { ctx: Ctx }) {
  const [rows, set] = useState<Preview[]>([]),
    [selected, pick] = useState<number[]>([]),
    [state, report] = useState(""),
    [filter, show] = useState(""),
    [busy, lock] = useState(false),
    [page, turn] = useState(0),
    [login, ask] = useState(false);
  const [fromFile, usingFile] = useState(false);
  function reset() {
    pick([]);
    set([]);
    ask(false);
    turn(0);
    show("");
    usingFile(false);
  }
  async function openFile(d: FormData) {
    reset();
    lock(true);
    report("");
    try {
      const file = d.get("file");
      if (
        !(file instanceof File) ||
        file.size > maxFile ||
        !/\.(csv|xlsx)$/i.test(file.name)
      )
        throw Error("INVALID");
      const [sheet] = await readSheets(file.name, await file.arrayBuffer());
      const site = String(d.get("site")).trim(),
        date = String(d.get("date"));
      set(previewSeoFile(ctx.m, sheet.rows, site, date));
      report(
        "Đang đối chiếu SEO · " + site + " · " + file.name + " · " + sheet.name,
      );
      usingFile(true);
    } catch {
      report(
        "Kiểm tra tiêu đề cột, định dạng ngày YYYY-MM-DD và giới hạn 5.000 dòng. Dùng .xlsx hoặc .csv UTF-8 tối đa 10 MB.",
      );
    } finally {
      lock(false);
    }
  }
  function scan() {
    reset();
    try {
      const list = previewContent(ctx.m, ctx.seat, loggedIn(), (k) =>
        localStorage.getItem(k),
      );
      set(list);
      report(list.length ? "" : "Chưa tìm thấy dữ liệu trên trình duyệt này.");
    } catch (e) {
      const missing = e instanceof Error && e.message === "LOGIN";
      ask(missing);
      report(
        missing
          ? "Đăng nhập trên trình duyệt này rồi kiểm tra lại."
          : "Không đọc được dữ liệu. Kiểm tra quyền và bộ nhớ trình duyệt.",
      );
    }
  }
  async function save() {
    if (!selected.length || busy) return;
    lock(true);
    try {
      if (!fromFile && !loggedIn()) {
        reset();
        ask(true);
        report("Phiên đã hết hạn. Vui lòng đăng nhập lại.");
        return;
      }
      const items = selected.flatMap((i) =>
        rows[i].item && !rows[i].issue ? [rows[i].item!] : [],
      );
      const check = duplicateCheck(ctx.m);
      if (items.some(check)) {
        report("Dữ liệu đã thay đổi. Hãy kiểm tra lại trước khi nhập.");
        return;
      }
      if (await ctx.act({ kind: "import-content", campaign: ctx.cid, items })) {
        reset();
        report(
          "Đã nhập " +
            items.length +
            " mục. " +
            (fromFile
              ? "Xem tại Báo cáo → SEO website."
              : "Bài viết được lưu vào Bản nháp. Dữ liệu gốc được giữ nguyên."),
        );
      } else report("Chưa nhập. Kiểm tra lại dữ liệu và thử lại.");
    } catch {
      report("Không thể nhập. Kiểm tra phiên đăng nhập và bộ nhớ trình duyệt.");
    } finally {
      lock(false);
    }
  }
  const valid = rows.filter((r) => !r.issue).length,
    duplicates = rows.filter((r) => r.issue.startsWith("Trùng")).length;
  const list = rows
    .map((r, i) => ({ ...r, i }))
    .filter(
      (r) =>
        !filter || (filter === "issue" ? !!r.issue : r.item?.type === filter),
    );
  return (
    <section className="card vstack">
      <div className="vbar">
        <h3 className="push">Đối chiếu dữ liệu cũ</h3>
        <button className="btn primary" disabled={busy} onClick={scan}>
          <FileSearch size={17} />
          Kiểm tra dữ liệu cũ
        </button>
      </div>
      <p>
        Chỉ đọc bài viết, ảnh đã lưu trực tiếp và số liệu SEO trên trình duyệt
        này. Bài được nhập vào <b>{nameOf(ctx.m, ctx.cid)}</b> với kênh đầu
        tiên. Kiểm tra nội dung và trình duyệt lại trước khi đăng. Ảnh và SEO
        dùng chung trong CRM Marketing.
      </p>
      <details className="ed-file">
        <summary>Nhập số liệu SEO từ Excel hoặc CSV</summary>
        <form
          className="vstack"
          onSubmit={(e) => {
            e.preventDefault();
            void openFile(new FormData(e.currentTarget));
          }}
        >
          <small>
            Dùng trang tính đầu tiên của báo cáo Search Console hoặc mẫu CRM.
            Ngày tổng hợp dùng cho dòng chưa có ngày. Tối đa 5.000 dòng, 10 MB.
          </small>
          <div className="vbar">
            <label>
              Website
              <input
                name="site"
                maxLength={150}
                required
                placeholder="example.test"
              />
            </label>
            <label>
              Ngày tổng hợp
              <input
                type="date"
                name="date"
                required
                defaultValue={dayVN(ctx.now)}
              />
            </label>
            <input
              aria-label="Chọn tệp SEO"
              name="file"
              type="file"
              accept=".xlsx,.csv"
              required
            />
          </div>
          <div className="vbar">
            <button
              type="button"
              className="link"
              onClick={() =>
                download([
                  {
                    name: "SEO",
                    rows: [
                      [
                        "Ngày",
                        "Từ khóa",
                        "URL",
                        "Lượt nhấp",
                        "Lượt hiển thị",
                        "Vị trí",
                      ],
                    ],
                  },
                ])
              }
            >
              Tải mẫu SEO
            </button>
            <button className="btn" disabled={busy}>
              Kiểm tra tệp
            </button>
            <a className="link" href="#reports-seo">
              Xem báo cáo SEO
            </a>
          </div>
        </form>
      </details>
      {state && (
        <div role="status">
          {state}{" "}
          {login && (
            <a className="link" href="index.html">
              Đăng nhập
            </a>
          )}
        </div>
      )}
      {!!rows.length && (
        <>
          <div className="vbar">
            <strong className="push">
              {valid} hợp lệ · {duplicates} trùng ·{" "}
              {rows.length - valid - duplicates} cần kiểm tra
            </strong>
            <select
              aria-label="Lọc dữ liệu cũ"
              value={filter}
              onChange={(e) => {
                show(e.target.value);
                turn(0);
              }}
            >
              <option value="">Tất cả</option>
              {Object.entries(kinds).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
              <option value="issue">Trùng hoặc lỗi</option>
            </select>
          </div>
          <div className="ed-import">
            {list.slice(page * 20, page * 20 + 20).map((r) => (
              <div className="ed-result" key={r.i}>
                <input
                  type="checkbox"
                  aria-label={"Chọn " + r.label}
                  disabled={
                    !!r.issue ||
                    busy ||
                    (!selected.includes(r.i) && selected.length >= 100)
                  }
                  checked={selected.includes(r.i)}
                  onChange={(e) =>
                    pick(
                      e.target.checked
                        ? [...selected, r.i]
                        : selected.filter((i) => i !== r.i),
                    )
                  }
                />
                <div>
                  <strong>{r.label}</strong>
                  {r.item && <PreviewInfo item={r.item} />}
                </div>
                <span className={r.issue ? "ed-warning" : "badge"}>
                  {r.issue || (r.item && kinds[r.item.type])}
                </span>
              </div>
            ))}
          </div>
          <div className="vbar">
            {list.length > 20 && (
              <>
                <button
                  className="btn"
                  disabled={!page}
                  onClick={() => turn(page - 1)}
                >
                  Trước
                </button>
                {page + 1}/{Math.ceil(list.length / 20)}
                <button
                  className="btn"
                  disabled={(page + 1) * 20 >= list.length}
                  onClick={() => turn(page + 1)}
                >
                  Sau
                </button>
              </>
            )}
            <small className="push">
              Tối đa 100 mục mỗi lượt. Trùng mã gốc, tiêu đề hoặc nội dung sẽ
              được tách riêng.
            </small>
            <button className="btn" disabled={busy} onClick={() => pick([])}>
              Bỏ chọn
            </button>
            <button
              className="btn primary"
              disabled={!selected.length || busy}
              onClick={save}
            >
              Xác nhận nhập ({selected.length})
            </button>
          </div>
        </>
      )}
    </section>
  );
}
export function MediaShelf({
  ctx,
  compose,
}: {
  ctx: Ctx;
  compose: (id: string) => void;
}) {
  const [message, say] = useState(""),
    [query, search] = useState(""),
    [busy, setBusy] = useState(false);
  const files = (ctx.m.media ?? []).filter((f) =>
    f.name.toLowerCase().includes(query.toLowerCase()),
  );
  async function upload(file: File) {
    const issue = "Chọn PNG, JPG hoặc WebP hợp lệ, tối đa 1 MB.";
    if (file.size > imageLimit) {
      say(issue);
      return;
    }
    setBusy(true);
    try {
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      const data = contentItem.parse({ type: "image", name: file.name, url });
      const img = new Image();
      img.src = url;
      await img.decode();
      if (duplicateCheck(ctx.m)(data)) {
        say("Ảnh này đã có trong thư viện.");
        return;
      }
      if (
        await ctx.act({
          kind: "import-content",
          campaign: ctx.cid,
          items: [data],
        })
      ) {
        search("");
        say("Đã thêm ảnh vào thư viện.");
      } else say("Chưa lưu được ảnh.");
    } catch {
      say(issue);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card vstack">
      <div className="vbar">
        <h3 className="push">
          <ImagePlus size={18} />
          Thư viện media · {files.length}
        </h3>
        <input
          type="search"
          placeholder="Tìm theo tên ảnh"
          aria-label="Tìm theo tên ảnh"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <input
          type="file"
          aria-label="Tải ảnh"
          disabled={busy}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
      </div>
      <small role="status">
        {message ||
          "Ảnh dùng chung cho các chiến dịch · PNG, JPG, WebP tối đa 1 MB."}
      </small>
      {!files.length && (
        <p>
          Chưa có ảnh phù hợp. Tải ảnh hoặc{" "}
          <a className="link" href="#studio-import">
            chọn ảnh từ dữ liệu cũ
          </a>
          .
        </p>
      )}
      <div className="ed-grid">
        {files.map((f) => (
          <button className="ed-media" onClick={() => compose(f.id)} key={f.id}>
            <img loading="lazy" alt="" src={f.url} />
            <b>{f.name}</b>
            <span>Dùng để soạn bài</span>
          </button>
        ))}
      </div>
    </section>
  );
}
