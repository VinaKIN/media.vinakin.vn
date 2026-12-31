import { useMemo, useState } from "react";
import { changed, eventNames } from "../../../components/crm/SalesUI";
import { useSales } from "../../../components/crm/useSales";
import { RecordLink } from "../../../components/crm/RecordLink";
import { needHref, useGaps } from "../../../components/crm/DataGaps";
import { connectTab } from "../../../components/crm/web/names";
import { days, localDay, num, vi } from "../../../lib/crm/sales-calc";
import { titles } from "../../../lib/group/model";
import { type Kind, type Row } from "../../../lib/crm/sales-model";
import { binDays, kindNames } from "../../../shared/data/logic/bin";
import {
  importKinds,
  leaderOnly,
  type ImportKind,
} from "../../../shared/data/logic/import-plan";
import { saveFile } from "../../../shared/record/ImportWizard";
import { wordKey } from "../logic/lists";
import { needs, strayText, toFill } from "../logic/quality";
import { Dialog, FactsList, SettingHead } from "./kit";

const capital = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
const nameOf = (kind: Kind) => capital(kindNames[kind] ?? "hồ sơ");

export function ImportRuns() {
  const m = useSales(),
    all = m.db.settings?.imports ?? [],
    // Whoever is not in charge only sees and undoes their own files.
    runs = m.leader ? all : all.filter((x) => x.by === m.role),
    [asking, ask] = useState<string>();
  const run = runs.find((x) => x.id === asking);
  return (
    <>
      {!runs.length && <p>Chưa có lần nhập nào.</p>}
      {runs.map((x) => {
        const old = days(x.at.slice(0, 10), m.today) > 7;
        return (
          <div key={x.id} className="sx-event">
            <div className="section-title">
              <b>
                {x.id} · {importKinds[x.what as ImportKind] ?? x.what} ·{" "}
                {x.file}
              </b>
              {x.undone ? (
                <span className="im-tag">Đã hoàn tác {vi(x.undone)}</span>
              ) : old ? (
                <span className="im-tag">Quá 7 ngày, không hoàn tác được</span>
              ) : (
                <button type="button" onClick={() => ask(x.id)}>
                  Hoàn tác
                </button>
              )}
            </div>
            <small>
              {vi(x.at)} · {titles[x.by]} · Thêm {num(x.created.length)} · Cập
              nhật {num(x.updated.length)} · Không nhập {num(x.failed)}
            </small>
            {!!x.kept?.length && (
              <small>
                Giữ lại {x.kept.length} hồ sơ vì đã được dùng hoặc đã sửa tiếp:{" "}
                {x.kept.slice(0, 10).map((id) => (
                  <RecordLink key={id} id={id} label={id + " "} />
                ))}
                {x.kept.length > 10 ? "và " + (x.kept.length - 10) + " mã" : ""}
              </small>
            )}
          </div>
        );
      })}
      {run && (
        <Dialog
          title={"Hoàn tác " + run.id}
          save="Hoàn tác lần nhập"
          onClose={() => ask(undefined)}
          onSave={() => {
            if (
              m.run(
                { id: "settings", action: "unimport", rep: run.id },
                "Đã hoàn tác " + run.id + ".",
              )
            )
              ask(undefined);
          }}
        >
          <p>
            {run.what === "stock"
              ? "Lập " +
                num(run.created.length) +
                " phiếu đảo để trả tồn về như trước. Phiếu cũ được giữ."
              : "Đưa " +
                num(run.created.length) +
                " hồ sơ đã thêm vào Thùng rác và trả " +
                num(run.updated.length) +
                " hồ sơ về giá trị trước khi nhập."}
          </p>
          <p>
            Hồ sơ đã được sửa tiếp hoặc đã có chứng từ gắn vào thì giữ lại và
            được liệt kê.
          </p>
        </Dialog>
      )}
    </>
  );
}
export function Imports() {
  const m = useSales();
  return (
    <>
      <SettingHead
        used={[
          ["Khách hàng", "crm-customers"],
          ["Hàng hóa", "crm-products"],
          ["Báo giá", "crm-quotes"],
          ["Đơn hàng", "crm-orders"],
        ]}
      />
      <div className="st-links compact">
        {(Object.keys(importKinds) as ImportKind[])
          .filter((k) => m.leader || !leaderOnly.includes(k))
          .map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => m.set({ op: "import", what: k })}
            >
              <b>Nhập {importKinds[k].toLowerCase()}</b>
            </button>
          ))}
      </div>
      <h3>Lịch sử nhập</h3>
      <ImportRuns />
    </>
  );
}

export function Quality() {
  return (
    <>
      <SettingHead
        used={[
          ["Bàn làm việc", "crm-workspace"],
          ["Báo cáo", "crm-reports", { tab: "Chất lượng dữ liệu" }],
          ["Khách hàng", "crm-customers"],
        ]}
      />
      <QualityList />
    </>
  );
}
export function QualityList() {
  const m = useSales(),
    found = useGaps();
  return (
    <>
      <p>Bấm một dòng để mở đúng các hồ sơ đó và sửa nhanh.</p>
      <div className="st-list">
        {[...toFill, "idle" as const].map((need) => {
          const rows = found[need];
          return (
            <div key={need}>
              <b>{needs[need]}</b>
              <small className={rows.length ? "gold" : "green"}>
                {rows.length ? num(rows.length) + " hồ sơ" : "Đủ"}
              </small>
              {rows.length > 0 && (
                <span>
                  <a className="sx-link" href={needHref(m, need)}>
                    Mở danh sách
                  </a>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {found.words.length > 0 && (
        <details className="sx-lookup" open={m.params.list === "words"}>
          <summary>Giá trị ngoài danh mục · {found.words.length}</summary>
          <div className="st-list">
            {found.words.slice(0, 100).map((r) => (
              <div key={r.id}>
                <RecordLink id={r.id} label={r.id + " · " + r.name} />
                <small>{strayText(m.db, r)}</small>
              </div>
            ))}
          </div>
          <a
            className="sx-link"
            href={m.href("crm-all", { tab: "Thiết lập", section: "lists" })}
          >
            Thêm vào danh mục hoặc gộp
          </a>
        </details>
      )}
    </>
  );
}

export function Bin() {
  const m = useSales(),
    [q, find] = useState(""),
    [asking, ask] = useState<Row | "old">();
  const all = m.bin
      .filter((r) => r.deleted)
      .sort((a, b) => b.deleted!.at.localeCompare(a.deleted!.at)),
    rows = all.filter(
      (r) => !q || wordKey(r.id + " " + r.name).includes(wordKey(q)),
    ),
    left = (r: Row) => binDays - days(r.deleted!.at, m.today),
    old = all.filter((r) => left(r) < 0),
    going = asking === "old" ? old : asking ? [asking] : [];
  return (
    <>
      <p>
        Hồ sơ ở đây không tính vào số đếm, tìm kiếm, báo cáo và so trùng. Giữ{" "}
        {binDays} ngày.
      </p>
      <div className="sx-line">
        <label>
          Tìm theo mã hoặc tên
          <input
            type="search"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        {m.role === "director" && old.length > 0 && (
          <button type="button" onClick={() => ask("old")}>
            Dọn {old.length} hồ sơ quá hạn
          </button>
        )}
      </div>
      {!rows.length && (
        <p>{all.length ? "Không tìm thấy." : "Thùng rác đang trống."}</p>
      )}
      <div className="st-list">
        {rows.slice(0, 200).map((r) => (
          <div key={r.id}>
            <b>
              {r.id} · {r.name}
            </b>
            <small>
              {nameOf(r.kind)} · {titles[r.deleted!.by]} xóa {vi(r.deleted!.at)}{" "}
              · {left(r) >= 0 ? "còn " + left(r) + " ngày" : "đã quá hạn"}
            </small>
            <span>
              {left(r) >= 0 && (
                <button
                  type="button"
                  onClick={() =>
                    m.run(
                      { id: r.id, action: "restore" },
                      "Đã khôi phục " + r.id + ".",
                    )
                  }
                >
                  Khôi phục
                </button>
              )}
              {m.role === "director" && (
                <button type="button" onClick={() => ask(r)}>
                  Xóa vĩnh viễn
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
      {rows.length > 200 && (
        <p>Còn {rows.length - 200} hồ sơ. Tìm theo mã để thu hẹp.</p>
      )}
      {going.length > 0 && (
        <Dialog
          title={
            asking === "old"
              ? "Dọn hồ sơ quá hạn"
              : "Xóa vĩnh viễn " + going[0].id
          }
          save="Xóa vĩnh viễn"
          onClose={() => ask(undefined)}
          onSave={() => {
            if (
              m.run(
                going.map((r) => ({ id: r.id, action: "purge" as const })),
                "Đã xóa vĩnh viễn " + going.length + " hồ sơ.",
              )
            )
              ask(undefined);
          }}
        >
          <p>
            Xóa hẳn {going.length} hồ sơ cùng liên hệ và ghi chú đi kèm. Không
            khôi phục được. Nhật ký chỉ còn mã hồ sơ.
          </p>
          <label>
            <span>
              <input type="checkbox" required name="sure" /> Tôi chắc chắn xóa
              vĩnh viễn
            </span>
          </label>
        </Dialog>
      )}
    </>
  );
}

const parts: [string, Kind[]][] = [
  ["Khách hàng", ["customer", "lead", "dossier", "request", "event", "notice"]],
  ["Liên hệ", ["contact"]],
  ["Cơ hội, công trình", ["deal", "site"]],
  ["Báo giá", ["quote"]],
  [
    "Đơn hàng, sau bán",
    ["order", "return", "refund", "invoice", "warranty", "care"],
  ],
  ["Hoạt động, ghi chú", ["activity", "note"]],
  [
    "Hàng hóa, kho",
    ["product", "category", "movement", "stockout", "purchase", "lot"],
  ],
  ["Chính sách giá", ["policy", "closing"]],
  ["Thiết lập", ["config"]],
];
const verb = (action: string) => eventNames[action] ?? action;
export function ChangeLog() {
  const m = useSales(),
    [who, pick] = useState(""),
    [act, choose] = useState(""),
    [part, group] = useState(""),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [q, find] = useState(""),
    [n, more] = useState(50);
  const log = useMemo(
    () =>
      (m.delta?.log ?? [])
        .filter(
          (e) =>
            (m.db[e.id] || m.leader) &&
            // Written beside the change itself, so it would only say it twice.
            e.action !== "TAG_LINK_UPDATED",
        )
        .map((e) => ({
          e,
          // A record deleted for good is still known by its kind.
          kind: (m.delta?.rows[e.id] ?? m.base[e.id] ?? m.db[e.id])?.kind,
        }))
        .reverse(),
    [m.delta, m.base, m.db, m.leader],
  );
  const kinds = parts.find(([name]) => name === part)?.[1],
    actions = [...new Set(log.map(({ e }) => e.action))].sort((a, b) =>
      verb(a).localeCompare(verb(b), "vi"),
    ),
    rows = log.filter(
      ({ e, kind }) =>
        (!who || e.role === who) &&
        (!act || e.action === act) &&
        (!kinds || (kind && kinds.includes(kind))) &&
        (!from || localDay(e.at) >= from) &&
        (!to || localDay(e.at) <= to) &&
        (!q ||
          wordKey(e.id + " " + (m.db[e.id]?.name ?? "")).includes(wordKey(q))),
    );
  const again =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      more(50);
    };
  const select = (
    label: string,
    value: string,
    set: (v: string) => void,
    options: [string, string][],
  ) => (
    <label>
      {label}
      <select value={value} onChange={(e) => again(set)(e.target.value)}>
        <option value="">Tất cả</option>
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <div className="sx-line">
        <label>
          Mã hoặc tên
          <input
            type="search"
            value={q}
            onChange={(e) => again(find)(e.target.value)}
          />
        </label>
        {select(
          "Người",
          who,
          pick,
          (["director", "manager", "sale"] as const).map((r) => [r, titles[r]]),
        )}
        {select(
          "Loại thay đổi",
          act,
          choose,
          actions.map((a) => [a, verb(a)]),
        )}
        {select(
          "Phân hệ",
          part,
          group,
          parts.map(([name]) => [name, name]),
        )}
        <label>
          Từ ngày
          <input
            type="date"
            value={from}
            onChange={(e) => again(start)(e.target.value)}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            value={to}
            onChange={(e) => again(end)(e.target.value)}
          />
        </label>
      </div>
      <p role="status">
        {num(rows.length)} trong {num(log.length)} thay đổi trên trình duyệt
        này. Nhật ký chỉ xem, không sửa, không xóa.
      </p>
      {rows.slice(0, n).map(({ e }, i) => (
        <div key={i} className="sx-event">
          <b>
            {verb(e.action)} ·{" "}
            {e.id === "settings" ? (
              "Thiết lập"
            ) : m.db[e.id] && (m.db[e.id].rep || m.db[e.id].kind !== "deal") ? (
              <RecordLink id={e.id} label={e.id + " · " + m.db[e.id].name} />
            ) : (
              e.id
            )}
          </b>
          <small>
            {new Date(e.at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
              dateStyle: "short",
              timeStyle: "short",
            })}{" "}
            · {e.role === "finance" ? "Kế toán" : e.role === "warehouse" ? "Kho" : titles[e.role]}
            {e.reason ? " · " + e.reason.slice(0, 160) : ""}
          </small>
          {e.after !== "null" &&
            changed(e.before, e.after)
              .slice(0, 6)
              .map((c) => <small key={c}>{c}</small>)}
        </div>
      ))}
      {rows.length > n && (
        <button type="button" onClick={() => more(n + 50)}>
          Xem thêm
        </button>
      )}
    </>
  );
}

// The books as they were before the last copy was loaded, for this visit.
let previous: string | undefined;
export function Backup() {
  const m = useSales(),
    [file, choose] = useState<{ name: string; text: string }>(),
    [back, keep] = useState(previous);
  const save = (prefix: string) =>
    saveFile(prefix + "-" + m.today + ".json", m.backup(), "application/json");
  const seen = file ? m.inspect(file.text) : undefined,
    count = (rows: Partial<Record<Kind, number>>) =>
      (
        [
          "customer",
          "lead",
          "contact",
          "deal",
          "quote",
          "order",
          "product",
          "movement",
          "activity",
        ] as const
      ).map((k): [string, string] => [nameOf(k), num(rows[k] ?? 0)]);
  const now = m.inspect(m.backup());
  const load = (text: string, after: () => void) => {
    const current = m.backup();
    if (m.restore(text)) {
      previous = current;
      keep(current);
      after();
    }
  };
  return (
    <>
      <p>
        Bản sao chứa mọi thay đổi bán hàng và khách đã nhập trên trình duyệt
        này. Không gồm Chat, công trình thiết kế và ảnh hàng hóa.
      </p>
      <div className="sx-line">
        <button
          type="button"
          className="customer-button primary"
          onClick={() => save("CRM-ban-sao")}
        >
          Tải bản sao
        </button>
        <label>
          Nạp bản sao
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const input = e.currentTarget,
                f = input.files?.[0];
              if (f) choose({ name: f.name, text: await f.text() });
              input.value = "";
            }}
          />
        </label>
        {back && (
          <button
            type="button"
            onClick={() => {
              if (m.restore(back)) {
                previous = undefined;
                keep(undefined);
              }
            }}
          >
            Quay lại bản trước khi nạp
          </button>
        )}
        <a className="sx-link" href={m.href("crm-all", { op: "reset" })}>
          Khôi phục dữ liệu mẫu
        </a>
      </div>
      {now.ok && (
        <>
          <h3>Đang có trên trình duyệt này</h3>
          <FactsList items={count(now.rows)} />
        </>
      )}
      {file && seen && (
        <Dialog
          title="Nạp bản sao"
          save="Thay dữ liệu hiện tại"
          onClose={() => choose(undefined)}
          onSave={
            seen.ok
              ? () => {
                  save("CRM-truoc-khi-nap");
                  load(file.text, () => choose(undefined));
                }
              : undefined
          }
        >
          {seen.ok ? (
            <>
              <p>
                {file.name}
                {seen.at ? " · lưu ngày " + vi(seen.at) : ""}. Bản sao có:
              </p>
              <FactsList items={count(seen.rows)} />
              <p>
                Dữ liệu đang có sẽ được thay hết. Trước khi thay, trình duyệt
                tải về một bản sao của dữ liệu hiện tại và giữ tạm để bấm Quay
                lại.
              </p>
            </>
          ) : (
            <p className="red">{seen.error}</p>
          )}
        </Dialog>
      )}
    </>
  );
}

export function Links() {
  const m = useSales();
  const rows: [string, string, string][] = [
    ["gertio.com, romadio.com", "Chưa nối, đang mô phỏng", "Giai đoạn 2"],
    ["Facebook", "Chưa nối", "Giai đoạn 2"],
    ["Zalo OA", "Chưa nối", "Giai đoạn 2"],
    ["TikTok", "Chưa nối", "Giai đoạn 2"],
    ["Email @vinakin.vn", "Chưa nối", "Giai đoạn 1"],
    ["MISA AMIS Kế toán", "Chưa nối", "Giai đoạn 3"],
    ["Trợ lý AI", "Chưa nối", "Giai đoạn 5"],
  ];
  return (
    <>
      <p>
        <a className="sx-link" href={(m.portable?"settings.html":"/settings")+"#desk"}>Mở Thiết lập nhanh và kết nối đa kênh →</a>{" "}
        Trang này không có ô nhập khóa. Khóa do người quản trị đặt trên máy chủ.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Kết nối</th>
              <th>Trạng thái</th>
              <th>Mở ở</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]}>
                {r.map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {m.leader && (
        <a
          className="sx-link"
          href={m.href("crm-customers", { tab: connectTab })}
        >
          Mở Kết nối web
        </a>
      )}
    </>
  );
}
export function NotNow() {
  return (
    <details className="sx-lookup">
      <summary>Có trong AMIS nhưng không làm đợt này</summary>
      <ul>
        <li>
          Người dùng, quyền dữ liệu, dữ liệu nhạy cảm, nhật ký truy cập: cần
          đăng nhập thật, giai đoạn 1.
        </li>
        <li>
          Email, SMS, tổng đài, mạng xã hội, biểu mẫu web, API: cần khóa và tài
          khoản, giai đoạn 2.
        </li>
        <li>
          AMIS Kế toán, ký số, tiền lương, chấm công, mua hàng: giai đoạn 2 đến
          4.
        </li>
        <li>
          Tra cứu tồn chia sẻ, đơn vị vận chuyển, lưu trữ đám mây, mã QR thanh
          toán: sau giai đoạn 1.
        </li>
        <li>
          Tự vẽ quy trình tự động, huấn luyện trợ lý AI: giai đoạn 5. Đợt này
          dùng quy tắc cố định.
        </li>
        <li>
          Đa tiền tệ, thương mại điện tử, cổng đại lý có đăng nhập: ngoài phạm
          vi hoặc giai đoạn 3.
        </li>
      </ul>
    </details>
  );
}
