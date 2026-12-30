import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  History,
  Printer,
  Search,
} from "lucide-react";
import { readRoom } from "../../../shared/shell/marketing-data";
import { previewImport, type Candidate } from "../bridge";
import { empty, type Command } from "../operations";
import { norm, type Lead } from "./logic";
import { areas, type Destination } from "./kit";
import { steps, historic } from "./steps";

type Props = {
  allowed: (tag: Destination) => boolean;
  visit: (tag: Destination) => void;
  canImport: boolean;
  data: Lead[];
  submit: (command: Command) => Promise<boolean>;
  busy: boolean;
};
function Archive({
  data,
  submit,
  busy,
}: Pick<Props, "data" | "submit" | "busy">) {
  const [rows, set] = useState<Candidate[]>([]);
  const [selected, select] = useState<string[]>([]);
  const [status, tell] = useState("");
  const [reading, wait] = useState(false);
  async function scan() {
    wait(true);
    select([]);
    set([]);
    try {
      const old = await readRoom("v10b");
      const report = previewImport(old, data);
      set(report);
      tell(
        report.length
          ? report.filter((r) => r.entry).length +
              " nhu cầu mới trên " +
              report.length +
              " dòng. Dòng trùng cần đối chiếu thủ công."
          : "Chưa có nhu cầu phát sinh tại V10B trên trình duyệt này.",
      );
    } catch {
      tell("Không đọc được V10B. Giữ nguyên dữ liệu và kiểm tra bản lưu cũ.");
    } finally {
      wait(false);
    }
  }
  async function copy() {
    const entries = rows.flatMap((row) =>
      row.entry && selected.includes(row.id) ? [row.entry] : [],
    );
    if (!entries.length || busy || reading) return;
    wait(true);
    try {
      if (await submit({ op: "add", entries, place: empty, queue: false })) {
        set([]);
        select([]);
        tell(
          "Đã thêm " +
            entries.length +
            " nhu cầu vào Lead Data. Bổ sung địa bàn trước khi bàn giao.",
        );
      } else tell("Chưa nhập. Đối chiếu lại trước khi thử lại.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="op-archive">
      <summary>
        <History size={18} /> Đối chiếu bản V10B
      </summary>
      <p>
        Chỉ sao chép nhu cầu mới bạn chọn trên trình duyệt này. Giữ nguyên bản
        gốc. Lịch sử, địa bàn, quyền gửi và người phụ trách cần được kiểm tra
        riêng.
      </p>
      <div className="op-actions">
        <button className="op-btn" disabled={busy || reading} onClick={scan}>
          Kiểm tra V10B
        </button>
        <a href="marketing.html?archive=1">Mở bản V10B</a>
        <a href="#studio-import">Đối chiếu bài viết, ảnh và SEO</a>
      </div>
      <p role="status">{status}</p>
      {rows.length > 0 && (
        <>
          <div className="op-rows">
            {rows.map((r) => (
              <label key={r.id}>
                <input
                  type="checkbox"
                  disabled={!r.entry || reading || busy}
                  checked={selected.includes(r.id)}
                  onChange={(event) =>
                    select(
                      event.target.checked
                        ? [...selected, r.id]
                        : selected.filter((id) => r.id !== id),
                    )
                  }
                />
                <span>
                  <b>{r.id}</b> · {r.label}
                </span>
                <small>{r.status}</small>
              </label>
            ))}
          </div>
          <button
            className="op-btn"
            disabled={
              !selected.length || busy || reading || selected.length > 12000
            }
            onClick={copy}
          >
            Xác nhận nhập {selected.length} nhu cầu
          </button>
        </>
      )}
    </details>
  );
}
export function OperationMap(props: Props) {
  const { allowed, visit, canImport } = props;
  const [term, search] = useState("");
  const [focus, pick] = useState<Destination>("Studio nội dung");
  const groups = areas
    .map(([name, list]) => ({ name, list: list.filter(allowed) }))
    .filter((g) => g.list.length);
  const pages = groups.flatMap((g) => g.list);
  const found = pages.filter((tag) =>
    norm([tag, ...steps[tag], ...(historic[tag]??[]).map(([name])=>name)].join(" ")).includes(norm(term.trim())),
  );
  const current = found.includes(focus) ? focus : found[0];
  function selectTag(tag: Destination) {
    pick(tag);
    if (window.matchMedia("(max-width:1050px)").matches)
      requestAnimationFrame(() =>
        document
          .querySelector(".op-selected")
          ?.scrollIntoView({ block: "center" }),
      );
  }
  const journey: Destination[] = [
    "Studio nội dung",
    "Chiến dịch",
    "Workflow",
    "Hộp thư",
    "Lead Data",
    "CRM Kinh doanh",
    "Báo cáo",
  ];
  function card(tag: Destination) {
    const [who, input, job, result, next, idea] = steps[tag];
    return (
      <article key={tag} className="op-detail">
        <small>{groups.find((g) => g.list.includes(tag))?.name}</small>
        <h2>{tag}</h2>
        <b className="op-who">{who}</b>
        <dl>
          {[
            ["Đầu vào", input],
            ["Thao tác", job],
            ["Kết quả", result],
            ["Chuyển tiếp", next],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="op-idea">
          <b>Đề xuất nâng cấp</b>
          <p>{idea}</p>
        </div>
        <div className="op-actions">
          <button className="op-btn" onClick={() => visit(tag)}>
            Mở {tag} <ArrowRight size={16} />
          </button>
          {allowed(next) && (
            <button
              onClick={() => {
                search("");
                pick(next);
              }}
            >
              Xem bước kế <ChevronRight size={15} />
            </button>
          )}
        </div>
        {canImport && historic[tag] && (
          <div className="op-history">
            Mở trong CRM Marketing{" "}
            {historic[tag]?.map(([title, key]) => (
              <a key={key} href={"#" + key}>
                {title}
              </a>
            ))}
          </div>
        )}
      </article>
    );
  }
  return (
    <section className="op-map" aria-label="Sơ đồ vận hành Marketing">
      <div className="op-intro">
        <div>
          <small>CRM MARKETING · {pages.length} MỤC THEO VAI TRÒ</small>
          <h1>Hành trình từ nội dung đến doanh số</h1>
          <p>
            Chọn một mục để xem người xử lý, dữ liệu và bước tiếp theo. Mũi tên
            mô tả quy trình nghiệp vụ. Kênh thật chưa bật.
          </p>
        </div>
        <div className="op-actions">
          {canImport && (
            <button
              onClick={() => {
                const archive =
                  document.querySelector<HTMLDetailsElement>(".op-archive");
                if (archive) {
                  archive.open = true;
                  archive.querySelector("summary")?.focus();
                  archive.scrollIntoView({ block: "start" });
                }
              }}
            >
              <History size={17} /> Đối chiếu V10B
            </button>
          )}
          <button onClick={() => window.print()}>
            <Printer size={17} /> In sơ đồ
          </button>
        </div>
      </div>
      <div className="op-path" aria-label="Luồng chính">
        {journey.filter(allowed).map((tag, i) => (
          <button
            key={tag}
            aria-pressed={current === tag}
            onClick={() => {
              search("");
              selectTag(tag);
            }}
          >
            <span>{String(i + 1).padStart(2, "0")}</span>
            {tag}
            <ArrowRight size={14} />
          </button>
        ))}
      </div>
      {allowed("Báo cáo") && (
        <p className="op-loop">
          ↩ Kết quả bán quay về Báo cáo để điều chỉnh chiến dịch. Nhu cầu thiếu
          thông tin quay lại Marketing để bổ sung.
        </p>
      )}
      <div className="op-work">
        <div>
          <label className="op-filter">
            <Search size={18} />
            <input
              type="search"
              placeholder="Tìm mục, tác vụ, người xử lý…"
              aria-label="Tìm trong sơ đồ"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {groups.map(({ name, list }) => {
            const items = list.filter((tag) => found.includes(tag));
            return items.length ? (
              <div className="op-group" key={name}>
                <h3>{name}</h3>
                <div>
                  {items.map((tag) => (
                    <button
                      key={tag}
                      aria-pressed={tag === current}
                      onClick={() => selectTag(tag)}
                    >
                      {tag}
                      {tag === current ? (
                        <Check size={16} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : null;
          })}
          {!found.length && (
            <p>
              Không tìm thấy mục phù hợp.{" "}
              <button onClick={() => search("")}>Xóa bộ lọc</button>
            </p>
          )}
        </div>
        {current && (
          <div className="op-selected" aria-live="polite">
            {card(current)}
          </div>
        )}
      </div>
      {canImport && (
        <Archive data={props.data} submit={props.submit} busy={props.busy} />
      )}
      <div className="op-print">{pages.map(card)}</div>
    </section>
  );
}
