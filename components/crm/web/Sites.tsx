import { ProjectPhotos } from "../../../shared/ui/ProjectPhotos";
import { photoKey } from "../../../shared/ui/project-photo";
import { useMemo, useState } from "react";
import { useSales } from "../useSales";
import { Combo } from "../../../shared/ui/Combo";
import {
  Dialog,
  Facts,
  Field,
  Grid,
  Missing,
  NewButton,
  options,
  read,
  Tabs,
  Timeline,
  type Column,
  type KPI,
} from "../SalesUI";
import { MiniTable, Status } from "../record/CustomerTabs";
import { RecordDialog } from "../record/RecordDialog";
import { salesBrands, steps, type Row } from "../../../lib/crm/sales-model";
import {
  cash,
  debt,
  days,
  netTotal,
  plus,
  sum,
  total,
  vi,
} from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";
import { dealersOf, dealerTab } from "../../../lib/crm/dealers";
import {
  followDays,
  siteFile,
  siteKinds,
  siteMatches,
  siteState,
  siteSteps,
  siteTab,
  sourceNames,
  stageLabel,
  type Twin,
} from "../../../lib/crm/web-view";

export const dealLists = ["Bảng cơ hội", "Danh sách", "Ao cơ hội", siteTab];

export function Sites() {
  const m = useSales(),
    p = m.params,
    rows = m.rows("site"),
    r = m.db[p.view];
  const twins = useMemo(
    () => new Map(m.rows("site").map((x) => [x.id, m.twins(x)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m.db],
  );
  const state = (x: Row) => siteState(x, m.today),
    following = (x: Row) => x.status === "Đang theo dõi",
    clash = (x: Row) => !!twins.get(x.id)?.length,
    ending = (x: Row) => following(x) && x.project!.until <= plus(m.today, 14),
    soon = (x: Row) =>
      following(x) && !!x.eta && x.eta >= m.today && x.eta <= plus(m.today, 30);
  const kind: Column = ["Loại", (x) => x.group || "—"],
    city: Column = ["Tỉnh/thành", (x) => x.city || "—"],
    progress: Column = ["Tiến độ", (x) => x.points || "—"],
    owner: Column = ["Phụ trách", (x) => x.rep],
    follow: Column = ["Theo dõi", state],
    alert: Column = ["Cảnh báo", (x) => (clash(x) ? "Có thể trùng" : "—")];
  const count = (
    label: string,
    test: (x: Row) => boolean,
    info?: string,
  ): KPI => [label, rows.filter(test).length, test, info];
  return (
    <>
      <Grid
        title={siteTab}
        rows={rows}
        cols={[
          ["Công trình", (x) => x.name],
          ["Mã", (x) => x.id],
          kind,
          city,
          ["Khách hàng", (x) => m.db[x.customer ?? ""]?.name ?? "—"],
          ["Đại lý", (x) => m.db[x.project!.dealer]?.name ?? "—"],
          progress,
          ["Dự kiến lắp", (x) => x.eta ?? "", (x) => vi(x.eta) || "—"],
          alert,
          follow,
          [
            "Hạn theo dõi",
            (x) => x.project!.until,
            (x) => vi(x.project!.until),
          ],
          owner,
          ["Thương hiệu", (x) => x.brand || "—"],
        ]}
        filters={[owner, kind, city, progress, follow, alert]}
        metrics={[
          count("Đang theo dõi", following),
          count("Có thể trùng", clash),
          count(
            "Hết hạn trong 14 ngày",
            ending,
            "Gồm cả công trình đã quá hạn theo dõi.",
          ),
          count("Lắp trong 30 ngày", soon),
        ]}
        before={<Tabs names={dealLists} fresh={[siteTab]} />}
        tools={<NewButton label="Thêm công trình" />}
      />
      {p.view === "new" || (p.edit && r?.kind === "site") ? (
        <SiteForm row={p.edit ? r : undefined} />
      ) : r?.kind === "site" ? (
        <SiteDetail key={r.id} row={r} twins={twins.get(r.id) ?? []} />
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}

function SiteForm({ row }: { row?: Row }) {
  const m = useSales(),
    x = row?.project;
  return (
    <Dialog
      title={row ? "Sửa " + row.id : "Thêm công trình"}
      onClose={row ? () => m.set({ edit: "" }, true) : undefined}
      onSave={(f) => {
        const v = (k: string) => read(f, k),
          id = row?.id ?? m.next("site");
        if (
          m.run(
            {
              id,
              action: "save",
              data: {
                kind: "site",
                name: v("name"),
                group: v("group"),
                city: v("city"),
                address: v("address"),
                customer: v("customer"),
                brand: v("brand"),
                points: v("points"),
                eta: v("eta") || undefined,
                note: v("note"),
                rep: m.leader ? v("rep") : reps[0],
                project: {
                  investor: v("investor"),
                  ownerPhone: v("ownerPhone"),
                  architect: v("architect"),
                  contractor: v("contractor"),
                  dealer: v("dealer"),
                  from: x?.from ?? m.today,
                  until: x?.until ?? plus(m.today, followDays),
                },
              },
            },
            "Đã lưu " + id + ".",
          )
        )
          m.set({ view: id, edit: "", op: "" }, true);
      }}
    >
      <div className="sx-fields">
        <Field name="name" label="Tên công trình" required value={row?.name} />
        <Field
          name="group"
          label="Loại"
          options={siteKinds}
          required
          value={row?.group}
        />
        <Field name="city" label="Tỉnh/thành" required value={row?.city} />
        <Field name="address" label="Địa chỉ" value={row?.address} />
        <Field
          name="points"
          label="Tiến độ"
          options={siteSteps}
          required
          value={row?.points || siteSteps[0]}
        />
        <Field name="eta" type="date" label="Dự kiến lắp" value={row?.eta} />
        <Field
          name="brand"
          label="Thương hiệu"
          options={salesBrands}
          value={row?.brand}
        />
        {m.leader && (
          <Field
            name="rep"
            label="Phụ trách"
            options={reps}
            required
            value={row?.rep}
          />
        )}
      </div>
      <h3>Các bên</h3>
      <div className="sx-fields">
        <Field
          name="customer"
          label="Khách hàng"
          options={options(m.rows("customer").filter((c) => !c.mergedInto))}
          value={row?.customer}
        />
        <Field
          name="dealer"
          label="Đại lý"
          options={options(dealersOf(m.db))}
          value={x?.dealer}
        />
        <Field name="investor" label="Chủ đầu tư" value={x?.investor} />
        <Field
          name="ownerPhone"
          type="tel"
          label="Điện thoại chủ nhà"
          value={x?.ownerPhone}
        />
        <Field name="architect" label="Kiến trúc sư" value={x?.architect} />
        <Field name="contractor" label="Nhà thầu" value={x?.contractor} />
      </div>
      <Field name="note" type="textarea" label="Ghi chú" value={row?.note} />
    </Dialog>
  );
}

function SiteDetail({ row: r, twins }: { row: Row; twins: Twin[] }) {
  const m = useSales(),
    x = r.project!,
    file = siteFile(m.db, r.id),
    tabs = ["Tổng quan", "Hồ sơ liên quan", "Lịch sử"],
    section = m.params.section || tabs[0],
    [asking, ask] = useState<"extend" | "toggle" | "deal">();
  const papers =
    file.dossiers.length +
    file.deals.length +
    file.quotes.length +
    file.orders.length;
  const client = m.db[r.customer ?? ""],
    dealer = m.db[x.dealer];
  return (
    <RecordDialog
      row={r}
      title={"Công trình · " + r.name}
      bar={
        <>
          <button type="button" onClick={() => m.set({ edit: "1" })}>
            Sửa
          </button>
          {r.status === "Đang theo dõi" && (
            <button type="button" onClick={() => ask("extend")}>
              Gia hạn theo dõi
            </button>
          )}
          {(!x.verdict || x.verdict.keep || m.leader) && (
            <button type="button" onClick={() => ask("toggle")}>
              {r.status === "Đang theo dõi" ? "Dừng theo dõi" : "Theo dõi lại"}
            </button>
          )}
        </>
      }
    >
      <Tabs names={tabs} param="section" counts={{ [tabs[1]]: papers }} />
      {section === tabs[2] ? (
        <Timeline id={r.id} />
      ) : section === tabs[1] ? (
        <SiteFiles row={r} file={file} linkDeal={() => ask("deal")} />
      ) : (
        <>
          <Clash row={r} twins={twins} />
          <Facts
            items={[
              ["Theo dõi", <Status key="s" value={siteState(r, m.today)} />],
              [
                "Thời hạn",
                vi(x.from) +
                  " – " +
                  vi(x.until) +
                  (r.status === "Đang theo dõi" && x.until >= m.today
                    ? " · còn " + days(m.today, x.until) + " ngày"
                    : ""),
              ],
              ["Loại", r.group],
              ["Tỉnh/thành", r.city],
              ["Địa chỉ", r.address],
              ["Tiến độ", r.points],
              ["Dự kiến lắp", vi(r.eta)],
              ["Thương hiệu", r.brand],
              ["Phụ trách", r.rep],
              [
                "Khách hàng",
                client && (
                  <a
                    key="c"
                    href={m.href("crm-customers", { view: client.id })}
                  >
                    {client.name}
                  </a>
                ),
              ],
              [
                "Đại lý",
                dealer && (
                  <a
                    key="d"
                    href={m.href("crm-customers", {
                      tab: dealerTab,
                      view: dealer.id,
                    })}
                  >
                    {dealer.name}
                  </a>
                ),
              ],
              ["Chủ đầu tư", x.investor],
              ["Điện thoại chủ nhà", x.ownerPhone],
              ["Kiến trúc sư", x.architect],
              ["Nhà thầu", x.contractor],
              ["Ghi chú", r.note],
            ]}
          />
          <ProjectPhotos albumKey={photoKey(["sales", m.role, m.previewProfile || m.sellerRep || "local", r.kind, r.id])} />
          <h3>Tiền theo đơn hàng</h3>
          <Facts
            items={[
              ["Giá trị đơn gồm VAT", cash(sum(file.orders, netTotal))],
              ["Còn phải thu", cash(sum(file.orders, debt))],
              ["Hoạt động", file.activities.length + " việc"],
            ]}
          />
        </>
      )}
      {asking === "deal" ? (
        <Dialog
          title={"Gắn cơ hội vào " + r.id}
          onClose={() => ask(undefined)}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: read(f, "deal"),
                  action: "link",
                  data: { site: r.id },
                },
                "Đã gắn cơ hội. Báo giá và đơn của cơ hội cũng vào công trình.",
              )
            )
              ask(undefined);
          }}
        >
          <Field
            name="deal"
            label="Cơ hội"
            required
            options={options(m.rows("deal").filter((d) => d.rep && !d.site))}
          />
        </Dialog>
      ) : (
        asking && (
          <Dialog
            title={
              (asking === "extend"
                ? "Gia hạn theo dõi"
                : r.status === "Đang theo dõi"
                  ? "Dừng theo dõi"
                  : "Theo dõi lại") +
              " · " +
              r.id
            }
            save="Xác nhận"
            onClose={() => ask(undefined)}
            onSave={(f) => {
              if (
                m.run(
                  {
                    id: r.id,
                    action: asking,
                    date: read(f, "date") || undefined,
                    reason: read(f, "reason"),
                  },
                  "Đã cập nhật theo dõi.",
                )
              )
                ask(undefined);
            }}
          >
            {asking === "extend" && (
              <Field
                name="date"
                type="date"
                label="Theo dõi đến"
                required
                value={plus(x.until > m.today ? x.until : m.today, followDays)}
              />
            )}
            <Field name="reason" type="textarea" label="Lý do" required />
          </Dialog>
        )
      )}
    </RecordDialog>
  );
}

// Two parties on one site. A Sale reads why; only a manager sees both and decides.
function Clash({ row: r, twins }: { row: Row; twins: Twin[] }) {
  const m = useSales(),
    { verdict } = r.project!,
    [choice, choose] = useState<{ keep: Row; drop: Row }>();
  const brief = (x: Row) => {
    const file = siteFile(m.db, x.id);
    return [
      x.id + " · " + x.name,
      x.rep,
      m.db[x.customer ?? ""]?.name ?? "—",
      m.db[x.project!.dealer]?.name ?? "—",
      vi(x.project!.from),
      String(file.quotes.length),
      cash(sum(file.deals, total)),
    ];
  };
  return (
    <>
      {verdict && (
        <p className={verdict.keep ? "green" : "gold"}>
          {vi(verdict.date)}, quản lý quyết định{" "}
          {verdict.keep
            ? "giao tiếp công trình này cho hồ sơ này"
            : "giao công trình này cho bên khác"}
          . Lý do: {verdict.reason}
        </p>
      )}
      {twins.map((t, i) => {
        const other = m.db[t.id ?? ""];
        return (
          <section
            key={t.id ?? i}
            className="panel sx-stack"
            aria-label="Có thể trùng"
          >
            <h3>Có thể trùng với công trình khác</h3>
            <p>Dấu hiệu: {t.reasons.join("; ")}.</p>
            {other && m.leader ? (
              <>
                <MiniTable
                  title="So sánh hai hồ sơ"
                  head={[
                    "Hồ sơ",
                    "Phụ trách",
                    "Khách hàng",
                    "Đại lý",
                    "Theo dõi từ",
                    "#Báo giá",
                    "#Cơ hội",
                  ]}
                  rows={[r, other].map((x) => ({
                    key: x.id,
                    cells: brief(x),
                  }))}
                  empty=""
                />
                <div className="sx-line">
                  <button
                    type="button"
                    onClick={() => choose({ keep: r, drop: other })}
                  >
                    Giao cho {r.id}
                  </button>
                  <button
                    type="button"
                    onClick={() => choose({ keep: other, drop: r })}
                  >
                    Giao cho {other.id}
                  </button>
                  <a
                    className="sx-link"
                    href={m.href("crm-deals", { tab: siteTab, view: other.id })}
                  >
                    Mở {other.id}
                  </a>
                </div>
              </>
            ) : other ? (
              <a href={m.href("crm-deals", { tab: siteTab, view: other.id })}>
                {other.id} · {other.name}, cũng do bạn phụ trách
              </a>
            ) : (
              <p>
                Bên kia do người khác phụ trách. QLKD xem cả hai và quyết định.
              </p>
            )}
          </section>
        );
      })}
      {choice && (
        <Dialog
          title={"Giao công trình cho " + choice.keep.id}
          save="Quyết định"
          onClose={() => choose(undefined)}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: choice.keep.id,
                  action: "settle",
                  reason: read(f, "reason"),
                  data: { target: choice.drop.id },
                },
                "Đã quyết định bên theo dõi.",
              )
            )
              choose(undefined);
          }}
        >
          <p>
            {choice.drop.id} chuyển sang Dừng theo dõi. Hồ sơ vẫn giữ nguyên.
          </p>
          <Field
            name="reason"
            type="textarea"
            label="Lý do"
            required
            hint="Cả hai bên đọc được. Không ghi tên hay giá của bên kia."
          />
        </Dialog>
      )}
    </>
  );
}

function SiteFiles({
  row: r,
  file,
  linkDeal,
}: {
  row: Row;
  file: ReturnType<typeof siteFile>;
  linkDeal: () => void;
}) {
  const m = useSales(),
    open = siteMatches(m.db, r),
    near = open.filter((x) => x.close).slice(0, 5),
    [other, pick] = useState("");
  const attach = (id: string) =>
    m.run(
      { id, action: "link", data: { site: r.id } },
      "Đã gắn " + id + " vào công trình.",
    );
  const link = (slug: "crm-deals" | "crm-quotes" | "crm-orders", x: Row) => (
    <a key="a" href={m.href(slug, { view: x.id })}>
      {x.id} · {x.name}
    </a>
  );
  return (
    <>
      <h3>Hồ sơ web</h3>
      <MiniTable
        title="Hồ sơ web đã gắn"
        head={["Hồ sơ", "Nguồn", "Giai đoạn", "#Dự kiến"]}
        rows={file.dossiers.map((d) => ({
          key: d.id,
          cells: [
            <a
              key="a"
              href={m.href("crm-customers", { tab: dealerTab, view: d.id })}
            >
              {d.id} · {d.name}
            </a>,
            sourceNames[d.dossier!.source],
            stageLabel(d.dossier!.stage),
            d.dossier!.value === null ? "Chưa có" : cash(d.dossier!.value),
          ],
        }))}
        empty="Chưa gắn hồ sơ web nào."
      />
      {near.length > 0 && <small>Gợi ý theo tên, tỉnh và đại lý:</small>}
      {near.map(({ row: d }) => (
        <div key={d.id} className="sx-line">
          <span>
            {d.id} · {d.name} · {m.db[d.customer ?? ""]?.name ?? d.city}
          </span>
          <button type="button" onClick={() => attach(d.id)}>
            Gắn {d.id}
          </button>
        </div>
      ))}
      <div className="sx-line">
        <Combo
          label="Hồ sơ web khác"
          value={other}
          onPick={pick}
          options={open.map(
            ({ row: d }) => [d.id, d.id + " · " + d.name] as const,
          )}
        />
        <button
          type="button"
          disabled={!other}
          onClick={() => {
            if (attach(other)) pick("");
          }}
        >
          Gắn hồ sơ
        </button>
      </div>
      <h3>Cơ hội</h3>
      <MiniTable
        title="Cơ hội"
        head={["Cơ hội", "Bước", "Trạng thái", "#Giá trị"]}
        rows={file.deals.map((d) => ({
          key: d.id,
          cells: [
            link("crm-deals", d),
            steps[(d.step ?? 1) - 1],
            d.status,
            cash(total(d)),
          ],
        }))}
        empty="Chưa có cơ hội."
      />
      <div className="sx-line">
        <button type="button" onClick={linkDeal}>
          Gắn cơ hội
        </button>
      </div>
      <h3>Báo giá</h3>
      <MiniTable
        title="Các đợt báo giá"
        head={["Báo giá", "Bản", "Trạng thái", "#Gồm VAT"]}
        rows={file.quotes.map((q) => ({
          key: q.id,
          cells: [
            link("crm-quotes", q),
            "v" + (q.version ?? 1),
            q.status,
            cash(total(q)),
          ],
        }))}
        empty="Chưa có báo giá."
      />
      <h3>Đơn hàng</h3>
      <MiniTable
        title="Đơn hàng"
        head={["Đơn", "Trạng thái", "#Gồm VAT", "#Còn nợ"]}
        rows={file.orders.map((o) => ({
          key: o.id,
          cells: [
            link("crm-orders", o),
            o.status,
            cash(netTotal(o)),
            cash(debt(o)),
          ],
        }))}
        empty="Chưa có đơn hàng."
      />
      <h3>Hoạt động</h3>
      <MiniTable
        title="Hoạt động"
        head={["Việc", "Ngày", "Trạng thái"]}
        rows={file.activities.slice(-10).map((a) => ({
          key: a.id,
          cells: [
            <a key="a" href={m.href("crm-activities", { view: a.id })}>
              {a.name}
            </a>,
            vi(a.date),
            a.status,
          ],
        }))}
        empty="Chưa có hoạt động."
      />
    </>
  );
}
