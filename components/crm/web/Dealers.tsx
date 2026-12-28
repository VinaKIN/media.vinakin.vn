import { useMemo, useState, type ReactNode } from "react";
import { useSales } from "../useSales";
import { Combo } from "../../../shared/ui/Combo";
import {
  Dialog,
  download,
  Facts,
  Field,
  Grid,
  Missing,
  options,
  read,
  Tabs,
  Timeline,
  type Column,
  type KPI,
} from "../SalesUI";
import { ListTabs } from "../after/AfterSales";
import { CustomerListTabs } from "../after/Leads";
import { Bars, ChartCard, Columns } from "../charts/Charts";
import { MiniTable, Status } from "../record/CustomerTabs";
import { RecordDialog } from "../record/RecordDialog";
import { Consents, consentTab, clock } from "./LeadWeb";
import { dealerStates, steps, type Row } from "../../../lib/crm/sales-model";
import { cash, ensure, num, short, sum, vi } from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";
import {
  dealersOf,
  dealerTab,
  dealerView,
  isDealer,
  monthlyNotice,
  noticeId,
  paceNames,
  profileOf,
  rankNames,
  tiersOf,
  type DealerView,
} from "../../../lib/crm/dealers";
import {
  dealerMatches,
  dossierLate,
  noContact,
  noContactText,
  sourceNames,
  stageLabel,
  stepHint,
} from "../../../lib/crm/web-view";
import { stages } from "../../../lib/web/rules";
import type { Source } from "../../../lib/web/contract";

export const dealerModes = [
  dealerTab,
  "Hồ sơ web",
  "Chờ xét",
  "Thông báo tháng",
];
// Every dealer's figures, worked out once per change of the records.
export function useDealers() {
  const { db, today, ledger } = useSales();
  return useMemo(
    () =>
      new Map(
        dealersOf(db).map((r) => [r.id, dealerView(db, r, today, ledger)]),
      ),
    [db, today, ledger],
  );
}

function Frame({ mode }: { mode: string }) {
  const m = useSales();
  if (m.params.full && m.db[m.params.view]) return null;
  return (
    <>
      <CustomerListTabs current={dealerTab} />
      <ListTabs
        within={dealerTab}
        names={m.leader ? dealerModes : dealerModes.slice(0, 2)}
        current={mode}
        counts={{
          "Hồ sơ web": m.rows("dossier").length,
          ...(m.leader
            ? {
                "Chờ xét": m
                  .rows("request")
                  .filter((r) => r.status === "Chờ xét").length,
              }
            : {}),
        }}
      />
    </>
  );
}

export function Dealers() {
  const m = useSales(),
    p = m.params,
    open = m.db[p.view];
  const mode =
    open?.kind === "dossier"
      ? dealerModes[1]
      : open?.kind === "request"
        ? dealerModes[2]
        : open?.kind === "notice"
          ? dealerModes[3]
          : (dealerModes.slice(0, m.leader ? 4 : 2).find((x) => x === p.mode) ??
            dealerModes[0]);
  if (mode === dealerModes[1]) return <Dossiers />;
  if (mode === dealerModes[2]) return <Requests />;
  if (mode === dealerModes[3]) return <Notices />;
  return <DealerList />;
}

const account = (a: { source: Source; ref: string }) =>
  sourceNames[a.source] + " · " + a.ref;
function DealerList() {
  const m = useSales(),
    p = m.params,
    all = useDealers(),
    rows = dealersOf(m.db),
    r = m.db[p.view];
  const v = (x: Row) => all.get(x.id)!;
  const rank: Column = ["Hạng", (x) => v(x).rankText],
    area: Column = ["Khu vực", (x) => profileOf(x).area || "—"],
    owner: Column = ["Phụ trách", (x) => x.rep],
    state: Column = ["Hợp tác", (x) => profileOf(x).state],
    risk: Column = [
      "Nguy cơ 90 ngày",
      (x) =>
        v(x).losing
          ? "Sắp xuống hạng"
          : v(x).falling
            ? "Có thể hụt mức đang đạt"
            : "—",
    ];
  const count = (label: string, test: (x: Row) => boolean): KPI => [
    label,
    rows.filter(test).length,
    test,
  ];
  return (
    <>
      <Grid
        title="Đại lý"
        rows={rows}
        cols={[
          ["Đại lý", (x) => x.name],
          rank,
          [
            "Mức chờ chốt",
            (x) =>
              v(x)
                .parts.filter((p) => p.rank !== p.approved)
                .map((p) => (p.brand ? p.brand + " " : "") + rankNames[p.rank])
                .join(", ") || "—",
          ],
          [
            "Doanh thu 12 tháng",
            (x) => v(x).total.revenue,
            (x) => cash(v(x).total.revenue),
          ],
          [
            "Còn thiếu để lên hạng",
            (x) => (Number.isFinite(v(x).toNext) ? v(x).toNext : 0),
            (x) => (Number.isFinite(v(x).toNext) ? cash(v(x).toNext) : "—"),
          ],
          [
            "Còn lại sau 90 ngày",
            (x) => v(x).total.remaining,
            (x) => cash(v(x).total.remaining),
          ],
          [
            "Cần mua để giữ mức",
            (x) => v(x).toKeep,
            (x) => (v(x).toKeep ? cash(v(x).toKeep) : "—"),
          ],
          ["Mua trước ngày", (x) => vi(v(x).deadline) || "—"],
          risk,
          ["Đà mua", (x) => paceNames[v(x).total.pace]],
          area,
          owner,
          state,
          ["Mã đại lý", (x) => profileOf(x).code],
        ]}
        filters={[rank, risk, area, owner, state]}
        metrics={[
          count("Đại lý", () => true),
          count("Đã có hạng", (x) => v(x).rankText !== rankNames[0]),
          count("Sắp xuống hạng", (x) => v(x).losing),
          count("Có đà mua", (x) => v(x).total.pace === "momentum"),
        ]}
        before={<Frame mode={dealerTab} />}
        tools={
          <a
            className="sx-link"
            href={m.href("crm-pricing-policy", { tab: "Hạng đại lý" })}
          >
            Xem quy tắc hạng
          </a>
        }
      />
      {isDealer(r) ? (
        p.edit ? (
          <ProfileForm row={r} />
        ) : (
          <DealerDetail row={r} view={v(r)} />
        )
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}

function ProfileForm({ row }: { row: Row }) {
  const m = useSales(),
    now = profileOf(row);
  return (
    <Dialog
      title={"Hồ sơ đại lý · " + row.id}
      onClose={() => m.set({ edit: "" }, true)}
      onSave={(f) => {
        if (
          m.run({
            id: row.id,
            action: "enroll",
            data: {
              dealer: {
                code: read(f, "code"),
                area: read(f, "area"),
                joined: read(f, "joined"),
                state: read(f, "state") as (typeof dealerStates)[number],
                accounts: now.accounts,
              },
            },
          })
        )
          m.set({ edit: "" }, true);
      }}
    >
      <div className="sx-fields">
        <Field name="code" label="Mã đại lý" required value={now.code} />
        <Field name="area" label="Khu vực" required value={now.area} />
        <Field
          name="joined"
          type="date"
          label="Ngày tham gia"
          required
          value={now.joined}
        />
        <Field
          name="state"
          label="Hợp tác"
          required
          options={dealerStates}
          value={now.state}
        />
      </div>
    </Dialog>
  );
}

function DealerDetail({ row: r, view: v }: { row: Row; view: DealerView }) {
  const m = useSales(),
    profile = profileOf(r),
    papers = m.rows("dossier").filter((d) => d.customer === r.id),
    tabs = [
      "Hạng",
      "Hàng giữ hạng",
      "Hồ sơ web",
      "Thông tin",
      consentTab,
      "Lịch sử",
    ],
    section = m.params.section || tabs[0];
  let body: ReactNode;
  if (section === tabs[1]) body = <KeepGoods row={r} view={v} />;
  else if (section === tabs[2])
    body = (
      <MiniTable
        title="Hồ sơ web của đại lý"
        head={["Hồ sơ", "Nguồn", "Giai đoạn web", "#Giá trị dự kiến"]}
        rows={papers.map((d) => ({
          key: d.id,
          cells: [
            <a
              key="a"
              href={m.href("crm-customers", { tab: dealerTab, view: d.id })}
            >
              {d.name}
            </a>,
            sourceNames[d.dossier!.source],
            stageLabel(d.dossier!.stage),
            d.dossier!.value === null ? "Chưa có" : cash(d.dossier!.value),
          ],
        }))}
        empty="Đại lý chưa gửi hồ sơ nào từ web."
      />
    );
  else if (section === tabs[3])
    body = (
      <Facts
        items={[
          ["Mã đại lý", profile.code],
          ["Khu vực", profile.area],
          ["Phụ trách", r.rep],
          ["Ngày tham gia", vi(profile.joined)],
          ["Hợp tác", profile.state],
          ["Điện thoại", r.phone],
          ["Email", r.email],
          [
            "Tài khoản web",
            profile.accounts.map(account).join(", ") || "Chưa gắn",
          ],
        ]}
      />
    );
  else if (section === consentTab) body = <Consents row={r} />;
  else if (section === tabs[5]) body = <Timeline id={r.id} />;
  else body = <Standing row={r} view={v} />;
  return (
    <RecordDialog
      row={r}
      title={"Đại lý · " + r.name}
      facts={[
        ["Hạng", v.rankText],
        ["Đà mua", paceNames[v.total.pace]],
      ]}
      bar={
        <>
          <a
            className="sx-link"
            href={m.href("crm-customers", { view: r.id, full: "1" })}
          >
            Hồ sơ khách hàng
          </a>
          {m.leader && (
            <button type="button" onClick={() => m.set({ edit: "1" })}>
              Sửa hồ sơ đại lý
            </button>
          )}
        </>
      }
    >
      <Tabs
        names={tabs}
        param="section"
        counts={{ "Hồ sơ web": papers.length }}
      />
      {body}
    </RecordDialog>
  );
}

function Standing({ row: r, view: v }: { row: Row; view: DealerView }) {
  const m = useSales(),
    rules = tiersOf(m.db),
    top = Math.max(0, ...v.parts.map((p) => p.approved));
  return (
    <>
      {v.parts.map((p) => (
        <section key={p.brand} className="sx-stack">
          {p.brand && <h3>{p.brand}</h3>}
          <Facts
            items={[
              ["Hạng đang áp dụng", <b key="r">{rankNames[p.approved]}</b>],
              ["Doanh thu 12 tháng gồm VAT", cash(p.revenue)],
              [
                "Mức doanh thu đang đạt",
                rankNames[p.rank] +
                  (p.rank !== p.approved ? ", chờ kỳ chốt" : ""),
              ],
              [
                "Còn thiếu để lên hạng",
                p.hold < 3
                  ? cash(p.toNext) + " để lên " + rankNames[p.hold + 1]
                  : "Đang ở hạng cao nhất",
              ],
              [
                "Sau 90 ngày nếu không mua thêm",
                cash(p.remaining) + " · " + rankNames[p.expectedRank],
              ],
              [
                p.hold > p.approved
                  ? "Cần mua thêm để giữ mức " + rankNames[p.hold]
                  : "Cần mua thêm để giữ hạng",
                p.toKeep > 0 && p.deadline
                  ? cash(p.toKeep) +
                    (p.deadline > m.today
                      ? ", trước ngày " + vi(p.deadline)
                      : ", doanh thu đã dưới mức")
                  : p.hold
                    ? "Không cần trong 90 ngày tới"
                    : "Chưa có hạng để giữ",
              ],
            ]}
          />
          {p.falling && p.deadline && (
            <p className="gold" role="status">
              {!p.losing
                ? "Doanh thu có thể xuống dưới mức " + rankNames[p.hold]
                : p.expectedRank
                  ? "Có nguy cơ xuống " + rankNames[p.expectedRank]
                  : "Có nguy cơ mất hạng"}{" "}
              {p.deadline > m.today
                ? "từ ngày " + vi(p.deadline)
                : "ở kỳ chốt tới"}
              .
            </p>
          )}
        </section>
      ))}
      <ChartCard
        title="Doanh thu từng tháng"
        unit="Đã ghi doanh số trừ hàng trả đã duyệt, gồm VAT"
        table={{
          head: ["Tháng", "Doanh thu"],
          rows: v.total.months.map((x) => [
            x.month.split("-").reverse().join("/"),
            cash(x.amount),
          ]),
        }}
      >
        <Columns
          items={v.total.months.map((x) => ({
            key: "T" + Number(x.month.slice(5)),
            label: x.month.split("-").reverse().join("/"),
            value: Math.max(0, x.amount),
          }))}
          format={short}
          full={cash}
        />
      </ChartCard>
      <h3>Theo thương hiệu</h3>
      <Bars
        items={v.total.brands.map((b) => ({
          key: b.name,
          label: b.name,
          value: Math.max(0, b.amount),
          display: cash(b.amount),
        }))}
        format={cash}
      />
      <h3>Quyền lợi {top ? "hạng " + rankNames[top] : ""}</h3>
      <p>
        {top
          ? rules.perks[top - 1]
          : "Đại lý có quyền lợi từ hạng Bạc trở lên."}
      </p>
      <small>
        Hạng chỉ đổi khi Giám đốc duyệt kỳ chốt. Mức hạng là mức giả định, chưa
        phải chính sách.
      </small>
      {!r.active && <p className="gold">Khách hàng đang ngừng theo dõi.</p>}
    </>
  );
}

// Goods a dealer may order on its own. The quantity is only a suggestion.
function KeepGoods({ row: r, view: v }: { row: Row; view: DealerView }) {
  const m = useSales(),
    part = v.parts.find((p) => p.toKeep) ?? v.parts[0],
    goods = m
      .rows("product")
      .filter(
        (x) => x.keep && x.active && (!part.brand || x.brand === part.brand),
      ),
    goals = [
      ["keep", "Giữ hạng", part.toKeep],
      ["next", "Lên hạng", part.hold < 3 ? part.toNext : 0],
    ] as const,
    [picked, pick] = useState(part.toKeep ? "keep" : "next"),
    missing = goals.find(([k]) => k === picked)![2],
    { share } = tiersOf(m.db);
  if (!goods.length)
    return (
      <p>
        Chưa có mã nào được đánh dấu. QLKD mở hàng hóa rồi bấm Đánh dấu hàng giữ
        hạng.
      </p>
    );
  return (
    <>
      <div className="sx-tabs" role="group" aria-label="Mục đích">
        {goals.map(([key, name, amount]) => (
          <button
            key={key}
            type="button"
            aria-pressed={picked === key}
            onClick={() => pick(key)}
          >
            {name} · {amount ? cash(amount) : "không thiếu"}
          </button>
        ))}
      </div>
      <MiniTable
        title="Gợi ý số lượng"
        head={["Hàng hóa", "#Tồn sẵn", "#Gợi ý", "#Thành tiền", "Bán hết sau"]}
        rows={goods.map((g) => {
          const s = m.keepGoods(r, g, missing, part.brand);
          return {
            key: g.id,
            cells: [
              g.id + " · " + g.name + (g.color ? " · " + g.color : ""),
              num(m.stock(g.id).available),
              num(s.qty) +
                (s.limited === "stock"
                  ? " (hết tồn)"
                  : s.limited === "share"
                    ? " (chạm giới hạn)"
                    : ""),
              cash(s.amount),
              !s.qty ? (
                "—"
              ) : s.days === null ? (
                <b key="d" className="gold">
                  Chưa có tốc độ bán
                </b>
              ) : (
                <span key="d" className={s.warn ? "red" : undefined}>
                  {num(s.days)} ngày{s.warn ? ", quá 90 ngày" : ""}
                </span>
              ),
            ],
          };
        })}
        empty=""
      />
      <small>
        Mỗi dòng là một cách mua riêng, không cộng lại. Tốc độ bán lấy theo
        lượng đại lý mua trong 90 ngày.{" "}
        {share === null
          ? "Chưa chốt giới hạn tỷ lệ hàng giữ hạng."
          : "Giới hạn " + share + "% doanh thu xét hạng."}{" "}
        Không nên mua vượt khả năng bán.
      </small>
    </>
  );
}

function Dossiers() {
  const m = useSales(),
    p = m.params,
    rows = m.rows("dossier"),
    r = m.db[p.view];
  const late = useMemo(
    () =>
      new Set(
        m
          .rows("dossier")
          .filter((x) => dossierLate(m.db, x, m.now))
          .map((x) => x.id),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m.db, m.now],
  );
  const running = (x: Row) =>
    !["done", "failed", ""].includes(x.dossier!.stage);
  const from: Column = ["Nguồn", (x) => sourceNames[x.dossier!.source]],
    stage: Column = ["Giai đoạn web", (x) => stageLabel(x.dossier!.stage)],
    state: Column = ["Trạng thái", (x) => x.status],
    owner: Column = ["Phụ trách", (x) => x.rep || "Chưa giao"],
    warn: Column = ["Lệch bước", (x) => (late.has(x.id) ? "Quá 7 ngày" : "—")];
  return (
    <>
      <Grid
        title="Hồ sơ web của đại lý"
        rows={rows}
        cols={[
          ["Hồ sơ", (x) => x.name],
          ["Mã trên web", (x) => x.dossier!.code],
          from,
          ["Đại lý", (x) => m.db[x.customer ?? ""]?.name ?? "Chưa gắn"],
          stage,
          [
            "Bước cơ hội",
            (x) => {
              const d = m.db[x.deal ?? ""];
              return d ? "B" + d.step + " · " + d.id : "Chưa gắn";
            },
          ],
          warn,
          [
            "Giá trị dự kiến",
            (x) => x.dossier!.value ?? 0,
            (x) => (x.dossier!.value === null ? "—" : cash(x.dossier!.value)),
          ],
          ["Chờ phản hồi", (x) => x.dossier!.pending],
          [
            "Cập nhật",
            (x) => x.dossier!.updated,
            (x) => clock(x.dossier!.updated),
          ],
          state,
          owner,
        ]}
        filters={[from, stage, state, owner, warn]}
        metrics={[
          ["Đang xử lý", rows.filter(running).length, running],
          [
            "Chờ đối chiếu",
            rows.filter((x) => x.status === "Chờ đối chiếu").length,
            (x) => x.status === "Chờ đối chiếu",
          ],
          [
            "Phiếu chờ phản hồi",
            sum(rows, (x) => x.dossier!.pending),
            (x) => x.dossier!.pending > 0,
          ],
          [
            "Giá trị dự kiến",
            short(sum(rows.filter(running), (x) => x.dossier!.value ?? 0)),
            running,
            "Không cộng vào doanh số hay dự báo cơ hội.",
          ],
        ]}
        before={<Frame mode={dealerModes[1]} />}
      />
      {r?.kind === "dossier" ? (
        <DossierDetail key={r.id} row={r} late={late.has(r.id)} />
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}
const deliverableNames: Record<string, string> = {
  drawing: "Bản vẽ",
  quote: "Báo giá",
  fabrication: "Bản gia công",
};
const groupNames: Record<string, string> = {
  cua_truot: "Cửa trượt",
  vach_kinh: "Vách kính",
  cua_di: "Cửa đi",
};
function DossierDetail({ row: r, late }: { row: Row; late: boolean }) {
  const m = useSales(),
    d = r.dossier!,
    client = m.db[r.customer ?? ""],
    deal = m.db[r.deal ?? ""],
    site = m.db[r.site ?? ""],
    [linking, link] = useState(false);
  return (
    <RecordDialog
      row={r}
      title={"Hồ sơ web · " + r.name}
      bar={
        <button type="button" onClick={() => link(true)}>
          Gắn cơ hội, công trình
        </button>
      }
    >
      <Tabs names={["Hồ sơ", "Lịch sử"]} param="section" />
      {m.params.section === "Lịch sử" ? (
        <Timeline id={r.id} />
      ) : (
        <>
          {r.status === "Chờ đối chiếu" && m.leader && <Reconcile row={r} />}
          <h3>Giai đoạn và bước cơ hội</h3>
          <MiniTable
            title="Giai đoạn web cạnh bước cơ hội"
            head={["Giai đoạn web", "Gợi ý bước", "Bước cơ hội"]}
            rows={[
              {
                key: "1",
                cells: [
                  stageLabel(d.stage) + (d.stage ? "" : " (" + d.raw + ")"),
                  stepHint(d.stage),
                  deal
                    ? "Bước " + deal.step + " · " + steps[deal.step! - 1]
                    : "Chưa gắn cơ hội",
                ],
              },
            ]}
            empty=""
          />
          {late && (
            <p className="gold" role="status">
              Hai bên lệch nhau quá 7 ngày. Kiểm tra rồi chuyển bước cơ hội nếu
              cần; hệ thống không tự chuyển.
            </p>
          )}
          <Facts
            items={[
              ["Nguồn", sourceNames[d.source]],
              ["Mã trên web", d.code],
              [
                "Đại lý",
                client ? (
                  <a
                    key="c"
                    href={m.href("crm-customers", {
                      tab: dealerTab,
                      view: client.id,
                    })}
                  >
                    {client.name}
                  </a>
                ) : (
                  d.dealer + ", chưa gắn"
                ),
              ],
              ["Tỉnh/thành", r.city],
              ["Thương hiệu", r.brand],
              ["Nhóm hàng", d.groups.map((g) => groupNames[g] ?? g).join(", ")],
              [
                "Cần giao",
                d.deliverables.map((x) => deliverableNames[x] ?? x).join(", "),
              ],
              [
                "Cách làm",
                d.approach &&
                  (d.approach === "propose"
                    ? "Đề xuất phương án"
                    : "Làm theo yêu cầu gửi"),
              ],
              [
                "Giá trị dự kiến gồm VAT",
                d.value === null ? "Chưa có" : cash(d.value),
              ],
              ["Phiếu chờ đại lý phản hồi", num(d.pending)],
              ["Phiên bản", num(d.revision)],
              ["Vào giai đoạn", clock(d.since)],
              ["Cập nhật", clock(d.updated)],
              [
                "Cơ hội",
                deal && (
                  <a key="d" href={m.href("crm-deals", { view: deal.id })}>
                    {deal.id} · {deal.name}
                  </a>
                ),
              ],
              [
                "Công trình",
                site && (
                  <a
                    key="s"
                    href={m.href("crm-deals", {
                      tab: "Công trình",
                      view: site.id,
                    })}
                  >
                    {site.id} · {site.name}
                  </a>
                ),
              ],
              ["Địa chỉ trên cổng", d.url],
            ]}
          />
          <small>
            Giá trị này không cộng vào doanh số hay dự báo. Tên và địa chỉ chủ
            nhà chỉ xem được trên cổng đại lý.
          </small>
        </>
      )}
      {linking && (
        <Dialog
          title={"Gắn hồ sơ " + r.id}
          onClose={() => link(false)}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: r.id,
                  action: "link",
                  data: { deal: read(f, "deal"), site: read(f, "site") },
                },
                "Đã gắn hồ sơ.",
              )
            )
              link(false);
          }}
        >
          <Field
            name="deal"
            label="Cơ hội"
            options={options(
              m
                .rows("deal")
                .filter((x) => !r.customer || x.customer === r.customer),
            )}
            value={r.deal}
          />
          <Field
            name="site"
            label="Công trình"
            options={options(m.rows("site"))}
            value={r.site}
          />
        </Dialog>
      )}
    </RecordDialog>
  );
}
// A dossier waits when its account or its stage is not known yet.
function Reconcile({ row: r }: { row: Row }) {
  const m = useSales(),
    d = r.dossier!,
    [asking, ask] = useState<"dealer" | "stage">();
  return (
    <section className="panel sx-stack" aria-label="Chờ đối chiếu">
      <h3>Chờ đối chiếu</h3>
      {!r.customer && (
        <p className="sx-line">
          <span>
            Tài khoản {d.dealer} trên {sourceNames[d.source]} chưa gắn với đại
            lý nào.
          </span>
          <button type="button" onClick={() => ask("dealer")}>
            Gắn đại lý
          </button>
        </p>
      )}
      {!d.stage && (
        <p className="sx-line">
          <span>Giai đoạn “{d.raw}” chưa có trong bộ chuẩn.</span>
          <button type="button" onClick={() => ask("stage")}>
            Xếp giai đoạn
          </button>
        </p>
      )}
      {asking && (
        <Dialog
          title={asking === "dealer" ? "Gắn đại lý" : "Xếp giai đoạn"}
          onClose={() => ask(undefined)}
          onSave={(f) => {
            if (
              m.run(
                asking === "dealer"
                  ? {
                      id: r.id,
                      action: "approve",
                      data: { customer: read(f, "customer") },
                    }
                  : {
                      id: r.id,
                      action: "advance",
                      data: { status: read(f, "stage") },
                    },
                "Đã đối chiếu.",
              )
            )
              ask(undefined);
          }}
        >
          {asking === "dealer" ? (
            <>
              <Field
                name="customer"
                label="Đại lý"
                required
                options={options(dealersOf(m.db))}
              />
              <p>
                Mọi hồ sơ sau này của tài khoản {d.dealer} cũng vào đại lý này.
              </p>
            </>
          ) : (
            <>
              <Field
                name="stage"
                label="Giai đoạn chuẩn"
                required
                options={stages.map((s) => [s.id, stageLabel(s.id)] as const)}
              />
              <p>
                {sourceNames[d.source]} gửi “{d.raw}” lần sau sẽ tự vào giai
                đoạn này.
              </p>
            </>
          )}
        </Dialog>
      )}
    </section>
  );
}

function Requests() {
  const m = useSales(),
    p = m.params,
    rows = m.rows("request").reverse(),
    r = m.db[p.view];
  const from: Column = ["Nguồn", (x) => sourceNames[x.inlet!.source]],
    state: Column = ["Trạng thái", (x) => x.status];
  const count = (label: string, test: (x: Row) => boolean): KPI => [
    label,
    rows.filter(test).length,
    test,
  ];
  return (
    <>
      <Grid
        title="Yêu cầu mở tài khoản đại lý"
        rows={rows}
        cols={[
          ["Đơn vị", (x) => x.name],
          ["Người liên hệ", (x) => x.receiver || "—"],
          ["Điện thoại", (x) => x.phone || "—"],
          from,
          [
            "Nhận lúc",
            (x) => x.inlet!.received,
            (x) => clock(x.inlet!.received),
          ],
          ["Tỉnh/thành", (x) => x.city || "—"],
          state,
          ["Mã", (x) => x.id],
        ]}
        filters={[from, state]}
        metrics={[
          count("Yêu cầu", () => true),
          count("Chờ xét", (x) => x.status === "Chờ xét"),
          count("Đã nhận", (x) => x.status === "Đã nhận làm đại lý"),
          count("Từ chối", (x) => x.status === "Từ chối"),
        ]}
        before={<Frame mode={dealerModes[2]} />}
      />
      {r?.kind === "request" ? (
        <RequestDetail key={r.id} row={r} />
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}
function RequestDetail({ row: r }: { row: Row }) {
  const m = useSales(),
    [asking, ask] = useState<"approve" | "reject">(),
    [chosen, choose] = useState(""),
    likely = dealerMatches(m.db, r).filter((x) => x.close),
    client = m.db[r.customer ?? ""],
    waiting = r.status === "Chờ xét";
  return (
    <RecordDialog
      row={r}
      title={"Yêu cầu · " + r.name}
      bar={
        waiting && (
          <>
            <button
              type="button"
              className="customer-button primary"
              onClick={() => ask("approve")}
            >
              Nhận làm đại lý
            </button>
            <button type="button" onClick={() => ask("reject")}>
              Từ chối
            </button>
          </>
        )
      }
    >
      {noContact(r) && (
        <p className="red" role="status">
          {noContactText}
        </p>
      )}
      {waiting && likely.length > 0 && (
        <section className="panel sx-stack" aria-label="Khách có thể trùng">
          <h3>Có thể là khách đang có</h3>
          {likely.map(({ row: c }) => (
            <div key={c.id} className="sx-line">
              <a href={m.href("crm-customers", { view: c.id })}>
                {c.id} · {c.name}
              </a>
              <button
                type="button"
                onClick={() => {
                  choose(c.id);
                  ask("approve");
                }}
              >
                Gắn vào khách này
              </button>
            </div>
          ))}
        </section>
      )}
      <Facts
        items={[
          ["Trạng thái", <Status key="s" value={r.status} />],
          ["Người liên hệ", r.receiver],
          ["Điện thoại", r.phone],
          ["Email", r.email],
          ["Tỉnh/thành", r.city],
          ["Nguồn", sourceNames[r.inlet!.source]],
          ["Mã yêu cầu trên web", r.inlet!.ref],
          ["Nhận lúc", clock(r.inlet!.received)],
          ["Sale được nêu tên", r.inlet!.sale],
          ["Nội dung", r.note],
          [
            "Khách tiềm năng",
            r.target && (
              <a key="t" href={m.href("crm-customers", { view: r.target })}>
                {r.target}
              </a>
            ),
          ],
          [
            "Khách hàng",
            client && (
              <a
                key="c"
                href={m.href("crm-customers", {
                  tab: dealerTab,
                  view: client.id,
                })}
              >
                {client.name}
              </a>
            ),
          ],
          ["Lý do", r.reason],
          ["Ngày xử lý", vi(r.handled)],
        ]}
      />
      <small>CRM không tạo tài khoản và không giữ mật khẩu trên web.</small>
      {asking === "approve" && (
        <Dialog
          title={"Nhận làm đại lý · " + r.id}
          save="Xác nhận"
          onClose={() => {
            ask(undefined);
            choose("");
          }}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: r.id,
                  action: "approve",
                  data: {
                    ...(chosen
                      ? { customer: chosen }
                      : { rep: read(f, "rep"), city: read(f, "city") }),
                    external: read(f, "external"),
                  },
                },
                "Đã nhận làm đại lý.",
              )
            )
              ask(undefined);
          }}
        >
          <Combo
            label="Khách hàng"
            value={chosen}
            onPick={choose}
            options={[
              ["", "Tạo khách mới"],
              ...dealerMatches(m.db, r).map(
                ({ row: c, close }) =>
                  [
                    c.id,
                    c.id + " · " + c.name + (close ? " · có thể trùng" : ""),
                  ] as const,
              ),
            ]}
          />
          {!chosen && (
            <div className="sx-fields">
              <Field name="rep" label="Phụ trách" options={reps} required />
              <Field
                name="city"
                label="Tỉnh/thành"
                value={r.city}
                required={!r.city}
              />
            </div>
          )}
          <Field
            name="external"
            label={"Mã tài khoản trên " + sourceNames[r.inlet!.source]}
            hint="Để trống nếu web chưa cấp."
          />
        </Dialog>
      )}
      {asking === "reject" && (
        <Dialog
          title={"Từ chối · " + r.id}
          save="Xác nhận"
          onClose={() => ask(undefined)}
          onSave={(f) => {
            if (
              m.run(
                { id: r.id, action: "reject", reason: read(f, "reason") },
                "Đã từ chối.",
              )
            )
              ask(undefined);
          }}
        >
          <Field name="reason" type="textarea" label="Lý do" required />
        </Dialog>
      )}
    </RecordDialog>
  );
}

// Monthly notices. Prepared, approved and exported here; nothing is sent.
function Notices() {
  const m = useSales(),
    p = m.params,
    all = useDealers(),
    month = m.today.slice(0, 7),
    rows = dealersOf(m.db),
    given = m.db[p.view],
    open = given?.kind === "notice" ? m.db[given.customer!] : given;
  const plan = (r: Row) => {
      const v = all.get(r.id)!;
      return monthlyNotice(m.db, r, m.today, v.total);
    },
    notice = (r: Row): Row | undefined => m.db[noticeId(month, r.id)];
  const stateOf = (r: Row) => {
    const x = plan(r);
    return x.eligible
      ? (notice(r)?.status ?? "Chưa soạn")
      : "Loại khỏi danh sách";
  };
  const state: Column = ["Thông báo", stateOf];
  const step = (
    chosen: Row[],
    from: string,
    action: "save" | "approve" | "issue",
    message: string,
  ) => {
    const fit = chosen.filter((r) => stateOf(r) === from);
    if (!fit.length) {
      m.warn("Không có thông báo nào ở trạng thái " + from + ".");
      return false;
    }
    return m.run(
      fit.map((r) => ({
        id: noticeId(month, r.id),
        action,
        data:
          action === "save"
            ? { kind: "notice" as const, customer: r.id }
            : undefined,
      })),
      message + " " + fit.length + " thông báo.",
    );
  };
  const count = (label: string): KPI => [
    label,
    rows.filter((r) => stateOf(r) === label).length,
    (r) => stateOf(r) === label,
  ];
  function exportList(chosen: Row[]) {
    const ready = chosen.filter((r) => stateOf(r) === "Đã duyệt");
    if (!step(ready, "Đã duyệt", "issue", "Đã xuất")) return;
    download("thong-bao-hang-" + month, [
      ["Đại lý", "Điện thoại", "Email", "Nội dung"],
      ...ready.map((r) => [
        r.name,
        r.phone ?? "",
        r.email ?? "",
        notice(r)!.note ?? "",
      ]),
    ]);
  }
  return (
    <>
      <Grid
        title={"Thông báo hạng tháng " + month.split("-").reverse().join("/")}
        rows={rows}
        cols={[
          ["Đại lý", (r) => r.name],
          state,
          [
            "Lý do loại",
            (r) => {
              const x = plan(r);
              return x.eligible ? "—" : x.reason;
            },
          ],
          ["Hạng", (r) => all.get(r.id)!.rankText],
          [
            "Cần mua để giữ mức",
            (r) => all.get(r.id)!.toKeep,
            (r) => (all.get(r.id)!.toKeep ? cash(all.get(r.id)!.toKeep) : "—"),
          ],
          ["Phụ trách", (r) => r.rep],
        ]}
        filters={[state, ["Phụ trách", (r) => r.rep]]}
        metrics={[
          count("Chưa soạn"),
          count("Nháp"),
          count("Đã duyệt"),
          count("Loại khỏi danh sách"),
        ]}
        showCSV={false}
        before={<Frame mode={dealerModes[3]} />}
        tools={<small>Chỉ soạn và xuất. CRM không gửi email hay Zalo.</small>}
        bulk={(chosen) => (
          <>
            <button
              type="button"
              onClick={() => step(chosen, "Chưa soạn", "save", "Đã soạn")}
            >
              Soạn nháp
            </button>
            <button
              type="button"
              onClick={() => step(chosen, "Nháp", "approve", "Đã duyệt")}
            >
              Duyệt
            </button>
            {m.leader && (
              <button type="button" onClick={() => exportList(chosen)}>
                Xuất danh sách
              </button>
            )}
          </>
        )}
      />
      {isDealer(open) ? (
        <NoticeDetail
          key={open.id + (notice(open)?.status ?? "")}
          dealer={open}
          notice={given?.kind === "notice" ? given : notice(open)}
          plan={plan(open)}
        />
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}
function NoticeDetail({
  dealer: r,
  notice: x,
  plan,
}: {
  dealer: Row;
  notice?: Row;
  plan: ReturnType<typeof monthlyNotice>;
}) {
  const m = useSales(),
    [editing, edit] = useState(false),
    id = x?.id ?? noticeId(m.today.slice(0, 7), r.id),
    text = x?.note || (plan.eligible ? plan.text : ""),
    title =
      "Thông báo hạng đại lý tháng " +
      m.today.slice(5, 7) +
      "/" +
      m.today.slice(0, 4);
  const copy = (value: string, name: string) =>
    navigator.clipboard.writeText(value).then(
      () => m.say("Đã chép nội dung cho " + name + "."),
      () => m.warn("Trình duyệt chặn chép. Hãy bôi đen và chép tay."),
    );
  const go = (action: "approve" | "issue", message: string) =>
    m.run({ id, action }, message);
  const save = (note: string) =>
    m.run(
      { id, action: "save", data: { kind: "notice", customer: r.id, note } },
      "Đã lưu nháp.",
    );
  return (
    <Dialog
      title={"Thông báo · " + r.name}
      bar={
        plan.eligible && (
          <>
            {!x && (
              <button
                type="button"
                className="customer-button primary"
                onClick={() => save(text)}
              >
                Soạn nháp
              </button>
            )}
            {x?.status === "Nháp" && (
              <button
                type="button"
                className="customer-button primary"
                onClick={() => go("approve", "Đã duyệt thông báo.")}
              >
                Duyệt
              </button>
            )}
            {x && x.status !== "Đã xuất" && (
              <button type="button" onClick={() => edit(true)}>
                Sửa nội dung
              </button>
            )}
            {x && x.status !== "Nháp" && (
              <>
                <button type="button" onClick={() => copy(text, "Zalo")}>
                  Chép cho Zalo
                </button>
                <button
                  type="button"
                  onClick={() => copy(title + "\n\n" + text, "email")}
                >
                  Chép cho email
                </button>
              </>
            )}
            {x?.status === "Đã duyệt" && (
              <button
                type="button"
                onClick={() => go("issue", "Đã đánh dấu đã xuất.")}
              >
                Đánh dấu đã xuất
              </button>
            )}
          </>
        )
      }
    >
      {plan.eligible ? (
        <>
          <Facts
            items={[
              ["Trạng thái", x?.status ?? "Chưa soạn"],
              ["Tiêu đề email", title],
              ["Email", r.email],
              ["Điện thoại Zalo", r.phone],
            ]}
          />
          <h3>Xem trước</h3>
          <p className="sx-quote" style={{ whiteSpace: "pre-line" }}>
            {text}
          </p>
          {!x && <small>Soạn nháp rồi duyệt mới chép hoặc xuất được.</small>}
        </>
      ) : (
        <p className="gold">Không đưa vào danh sách: {plan.reason}.</p>
      )}
      {x && <Timeline id={x.id} />}
      {editing && (
        <Dialog
          title={"Sửa nội dung · " + r.name}
          onClose={() => edit(false)}
          onSave={(f) => {
            ensure(read(f, "note"), "Nhập nội dung.");
            if (save(read(f, "note"))) edit(false);
          }}
        >
          <Field
            name="note"
            type="textarea"
            label="Nội dung"
            required
            value={text}
          />
          <small>Lưu lại sẽ đưa thông báo về Nháp và cần duyệt lại.</small>
        </Dialog>
      )}
    </Dialog>
  );
}
