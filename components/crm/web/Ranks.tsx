import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Facts, Field, read, Timeline } from "../SalesUI";
import { MiniTable } from "../record/CustomerTabs";
import { rankScopes, type Row } from "../../../lib/crm/sales-model";
import { cash, num, vi } from "../../../lib/crm/sales-calc";
import {
  closingRanks,
  dealerTab,
  levelsAt,
  openPeriod,
  rankNames,
  tiersOf,
} from "../../../lib/crm/dealers";

const monthOf = (day: string) => day.slice(5, 7) + "/" + day.slice(0, 4);
export function RankRules() {
  const m = useSales(),
    rules = tiersOf(m.db),
    levels = levelsAt(m.db, m.today),
    closings = m.rows("closing").sort((a, b) => b.id.localeCompare(a.id)),
    due = openPeriod(m.db, m.today),
    boss = m.role === "director",
    [asking, ask] = useState<"rules" | "levels" | "close">(),
    [shown, show] = useState<string>();
  const done = () => ask(undefined);
  const policies = (rank: number) =>
    m.rows("policy").filter((x) => x.rank === rank);
  return (
    <section className="panel sx sx-stack" aria-label="Quy tắc hạng đại lý">
      <div className="section-title">
        <h2>Quy tắc hạng đại lý</h2>
        <b className="gold">Mức giả định, chưa phải chính sách</b>
      </div>
      <MiniTable
        title="Mức hạng"
        head={["Hạng", "#Doanh thu 12 tháng từ", "Quyền lợi", "Chính sách giá"]}
        rows={levels.map((level, i) => ({
          key: String(i),
          cells: [
            <b key="r">{rankNames[i + 1]}</b>,
            cash(level),
            rules.perks[i],
            policies(i + 1)
              .map((x) => x.name)
              .join(", ") || "Chưa gắn",
          ],
        }))}
        empty=""
      />
      <Facts
        items={[
          ["Phạm vi xét", rules.scope],
          [
            "Ân hạn khi xuống hạng",
            rules.grace ? rules.grace + " ngày" : "Không có",
          ],
          [
            "Có đà mua",
            "3 tháng gần nhất tăng từ " +
              rules.growth +
              "% và có đơn trong ít nhất " +
              rules.active +
              " tháng",
          ],
          [
            "Giới hạn hàng giữ hạng",
            rules.share === null
              ? "Chưa chốt"
              : rules.share + "% doanh thu xét hạng",
          ],
          [
            "Giá theo hạng",
            rules.apply
              ? "Đang bật, vẫn chỉ áp một chính sách tốt nhất"
              : "Đang tắt",
          ],
        ]}
      />
      <small>
        Doanh thu xét hạng là doanh số đã ghi trừ hàng trả đã duyệt trong 12
        tháng, gồm VAT.
      </small>
      {boss && (
        <div className="sx-line">
          {due && (
            <button
              type="button"
              className="customer-button primary"
              onClick={() => ask("close")}
            >
              Chốt hạng tháng {monthOf(due)}
            </button>
          )}
          <button type="button" onClick={() => ask("rules")}>
            Sửa quy tắc
          </button>
          <button type="button" onClick={() => ask("levels")}>
            Thêm mức mới
          </button>
        </div>
      )}
      <h3>Các kỳ đã chốt</h3>
      <MiniTable
        title="Các kỳ đã chốt"
        head={[
          "Kỳ",
          "Duyệt ngày",
          "#Đại lý",
          "#Mức Bạc",
          "#Mức Vàng",
          "#Mức Bạch kim",
          "Chi tiết",
        ]}
        rows={closings.map((c) => ({
          key: c.id,
          cells: [
            monthOf(c.until!),
            vi(c.date),
            num(new Set(c.ranks!.map((x) => x.customer)).size),
            ...c.levels!.map((n) => cash(n)),
            <button
              key="b"
              type="button"
              aria-label={"Xem kỳ " + monthOf(c.until!)}
              onClick={() => show(c.id)}
            >
              Xem
            </button>,
          ],
        }))}
        empty="Chưa chốt kỳ nào."
      />
      <h3>Lịch sử mức hạng</h3>
      <MiniTable
        title="Lịch sử mức hạng"
        head={["Từ ngày", "#Bạc", "#Vàng", "#Bạch kim"]}
        rows={[...rules.history]
          .sort((a, b) => b.from.localeCompare(a.from))
          .map((x) => ({
            key: x.from,
            cells: [vi(x.from), ...x.levels.map((n) => cash(n))],
          }))}
        empty=""
      />
      {shown && m.db[shown] && (
        <Dialog
          title={"Kỳ chốt " + monthOf(m.db[shown].until!)}
          onClose={() => show(undefined)}
        >
          <RankTable ranks={m.db[shown].ranks!} />
          <Timeline id={shown} />
        </Dialog>
      )}
      {asking === "close" && due && <CloseForm until={due} close={done} />}
      {asking === "levels" && <LevelsForm close={done} />}
      {asking === "rules" && <RulesForm close={done} />}
    </section>
  );
}

function RankTable({ ranks }: { ranks: NonNullable<Row["ranks"]> }) {
  const m = useSales();
  return (
    <MiniTable
      title="Hạng từng đại lý"
      head={["Đại lý", "#Doanh thu xét", "Hạng cũ", "Hạng mới", "Áp dụng"]}
      rows={ranks.map((x) => ({
        key: x.customer + x.brand,
        cells: [
          <a
            key="a"
            href={m.href("crm-customers", { tab: dealerTab, view: x.customer })}
          >
            {m.db[x.customer]?.name ?? x.customer}
            {x.brand && " · " + x.brand}
          </a>,
          cash(x.revenue),
          rankNames[x.before],
          <span
            key="r"
            className={
              x.rank > x.before
                ? "green"
                : x.rank < x.before
                  ? "red"
                  : undefined
            }
          >
            {rankNames[x.rank]}
            {x.rank > x.before
              ? ", lên hạng"
              : x.rank < x.before
                ? ", xuống hạng"
                : ""}
          </span>,
          x.from ? "Từ " + vi(x.from) : "Ngay",
        ],
      }))}
      empty="Không có đại lý nào trong phạm vi của bạn."
    />
  );
}

function CloseForm({ until, close }: { until: string; close: () => void }) {
  const m = useSales(),
    plan = closingRanks(m.db, until, m.today);
  return (
    <Dialog
      wide
      title={"Chốt hạng tháng " + monthOf(until)}
      save="Duyệt kỳ chốt"
      onClose={close}
      onSave={() => {
        if (
          m.run(
            {
              id: "KC-" + until.slice(0, 7),
              action: "save",
              data: { kind: "closing" },
            },
            "Đã chốt hạng tháng " + monthOf(until) + ".",
          )
        )
          close();
      }}
    >
      <p>
        Tính 12 tháng đến hết {vi(until)}. Sau khi duyệt, kỳ này không đổi kể cả
        khi sửa mức hạng.
      </p>
      <RankTable ranks={plan.ranks} />
    </Dialog>
  );
}

function LevelsForm({ close }: { close: () => void }) {
  const m = useSales(),
    rules = tiersOf(m.db),
    now = levelsAt(m.db, m.today);
  return (
    <Dialog
      title="Thêm mức hạng"
      onClose={close}
      onSave={(f) => {
        const n = (k: string) => Number(read(f, k));
        if (
          m.run(
            {
              id: "settings",
              action: "save",
              data: {
                tiers: {
                  ...rules,
                  history: [
                    ...rules.history,
                    {
                      from: read(f, "from"),
                      levels: [n("silver"), n("gold"), n("platinum")],
                    },
                  ],
                },
              },
            },
            "Đã thêm mức hạng.",
          )
        )
          close();
      }}
    >
      <Field
        name="from"
        type="date"
        label="Áp dụng từ ngày"
        required
        value={m.today}
      />
      <div className="sx-fields">
        {(["silver", "gold", "platinum"] as const).map((k, i) => (
          <Field
            key={k}
            name={k}
            type="number"
            label={rankNames[i + 1] + " (đ)"}
            min={1}
            step={1}
            value={now[i]}
            required
          />
        ))}
      </div>
      <p>Mức cũ được giữ trong lịch sử. Các kỳ đã chốt không đổi.</p>
    </Dialog>
  );
}

function RulesForm({ close }: { close: () => void }) {
  const m = useSales(),
    rules = tiersOf(m.db);
  return (
    <Dialog
      title="Sửa quy tắc hạng"
      onClose={close}
      onSave={(f) => {
        const share = read(f, "share");
        if (
          m.run(
            {
              id: "settings",
              action: "save",
              data: {
                tiers: {
                  ...rules,
                  scope: read(f, "scope") as (typeof rankScopes)[number],
                  grace: Number(read(f, "grace")),
                  growth: Number(read(f, "growth")),
                  active: Number(read(f, "active")),
                  share: share ? Number(share) : null,
                  apply: f.get("apply") === "on",
                  perks: [read(f, "perk1"), read(f, "perk2"), read(f, "perk3")],
                },
              },
            },
            "Đã lưu quy tắc hạng.",
          )
        )
          close();
      }}
    >
      <Field
        name="scope"
        label="Phạm vi xét"
        options={rankScopes}
        required
        value={rules.scope}
        hint="Đổi phạm vi thì hạng tính lại từ kỳ chốt sau."
      />
      <div className="sx-fields">
        <Field
          name="grace"
          type="number"
          label="Ân hạn khi xuống hạng (ngày)"
          max={365}
          step={1}
          value={rules.grace}
          required
        />
        <Field
          name="share"
          type="number"
          label="Giới hạn hàng giữ hạng (%)"
          max={100}
          value={rules.share ?? ""}
          hint="Để trống khi chưa chốt."
        />
        <Field
          name="growth"
          type="number"
          label="Có đà: tăng từ (%)"
          max={100}
          value={rules.growth}
          required
        />
        <Field
          name="active"
          type="number"
          label="Có đà: số tháng có đơn"
          min={1}
          max={3}
          step={1}
          value={rules.active}
          required
        />
      </div>
      {rules.perks.map((perk, i) => (
        <Field
          key={i}
          name={"perk" + (i + 1)}
          type="textarea"
          label={"Quyền lợi hạng " + rankNames[i + 1]}
          value={perk}
        />
      ))}
      <label>
        <input type="checkbox" name="apply" defaultChecked={rules.apply} />
        Bật giá theo hạng cho các chính sách có gắn hạng
      </label>
    </Dialog>
  );
}
