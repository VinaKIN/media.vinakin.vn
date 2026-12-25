import { useState } from "react";
import { useSales } from "../../../components/crm/useSales";
import { RecordLink } from "../../../components/crm/RecordLink";
import { GoalsForm } from "../../../components/crm/reports/Goals";
import { ServiceSettings } from "../../../components/crm/after/AfterSales";
import { IntakeForm } from "../../../components/crm/web/Connect";
import { RankRules } from "../../../components/crm/web/Ranks";
import { connectTab } from "../../../components/crm/web/names";
import { leadTab } from "../../../lib/crm/after-view";
import { dealerTab, rankNames, rankTab } from "../../../lib/crm/dealers";
import { intakeOf } from "../../../lib/crm/web-view";
import { steps } from "../../../lib/crm/sales-model";
import { serviceDays } from "../../../lib/crm/sales-after";
import { cash, goalsFor, sum, vi } from "../../../lib/crm/sales-calc";
import { FormError } from "../../../shared/ui/form";
import { twinLabels } from "../../../shared/data/logic/twins";
import { docsOf, dupesOf, holdsOf, idleOf, scoringOf } from "../logic/rules";
import { scoreFields, scoreOf, scoreTests, signed } from "../logic/score";
import { type ScoreRule, twinFields } from "../logic/schema";
import { heldOrders, idleClients } from "../logic/watch";
import {
  Dialog,
  EditButton,
  FactsList,
  Field,
  read,
  RuleHistory,
  SettingHead,
  StartDay,
  Upcoming,
  useSaveRule,
} from "./kit";

type Close = { close?: () => void };
const useForm = () => {
  const [open, show] = useState(false);
  return { open, edit: () => show(true), close: () => show(false) };
};

export function StagesForm({ close }: Close) {
  const m = useSales(),
    done = close ?? m.close,
    [odds, rate] = useState(() =>
      steps.map((_, i) => String(m.db.settings.odds?.[i] ?? "")),
    );
  const open = m.rows("deal").filter((d) => d.status === "Đang mở"),
    moved = open.filter(
      (d) =>
        Number(odds[(d.step ?? 1) - 1]) !==
        m.db.settings.odds?.[(d.step ?? 1) - 1],
    ).length;
  return (
    <Dialog
      title="Quy trình bán hàng"
      onClose={close}
      onSave={(f) => {
        if (
          m.run({
            id: "settings",
            action: "save",
            data: {
              odds: odds.map(Number),
              deadlines: steps.map((_, i) => Number(read(f, "days" + i))),
            },
          })
        )
          done();
      }}
    >
      <p role="status">
        Tỷ lệ mới đổi dự báo của {moved} trong {open.length} cơ hội đang mở. Cơ
        hội đã đóng không đổi.
      </p>
      {steps.map((s, i) => (
        <div key={s} className="sx-line">
          <b>
            {i + 1}. {s}
          </b>
          <label>
            Tỷ lệ (%)
            <input
              name={"odds" + i}
              type="number"
              min={0}
              max={100}
              step="0.01"
              required
              value={odds[i]}
              onChange={(e) =>
                rate(odds.map((x, k) => (k === i ? e.target.value : x)))
              }
            />
          </label>
          <Field
            name={"days" + i}
            label="Số ngày"
            type="number"
            min={1}
            value={m.db.settings.deadlines?.[i]}
          />
        </div>
      ))}
    </Dialog>
  );
}
export function Stages() {
  const m = useSales(),
    form = useForm(),
    can = m.role === "director";
  return (
    <>
      <SettingHead
        used={[
          ["Cơ hội", "crm-deals"],
          ["Báo cáo", "crm-reports"],
        ]}
        keys={["odds", "deadlines"]}
        can={can}
      />
      <table>
        <thead>
          <tr>
            <th>Bước</th>
            <th>Tỷ lệ</th>
            <th>Số ngày</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s, i) => (
            <tr key={s}>
              <td>
                {i + 1}. {s}
              </td>
              <td>{m.db.settings.odds?.[i]}%</td>
              <td>{m.db.settings.deadlines?.[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Điều kiện chuyển bước cố định: phải có người phụ trách, có việc hẹn tiếp
        theo, và chỉ thắng khi có đơn đã xác nhận.
      </p>
      <EditButton can={can} label="Sửa quy trình" onClick={form.edit} />
      <RuleHistory keys={["odds", "deadlines"]} />
      {form.open && <StagesForm close={form.close} />}
    </>
  );
}

function DocsForm({ close }: { close: () => void }) {
  const m = useSales(),
    now = docsOf(m.db.settings),
    save = useSaveRule(close);
  const quotes = m.rows("quote"),
    draft = quotes.filter((q) => q.status === "Nháp").length;
  return (
    <Dialog
      title="Báo giá và đơn"
      onClose={close}
      onSave={(f) =>
        save(
          {
            docs: {
              quoteDays: Number(read(f, "quoteDays")),
              quoteWarn: Number(read(f, "quoteWarn")),
              draftDays: Number(read(f, "draftDays")),
              quoteNote: read(f, "quoteNote"),
              orderNote: read(f, "orderNote"),
            },
          },
          f,
          "quy tắc báo giá và đơn",
        )
      }
    >
      <p role="status">
        {draft} báo giá nháp theo luật mới khi lưu lại. {quotes.length - draft}{" "}
        báo giá đã trình hoặc đã gửi giữ hạn cũ.
      </p>
      <div className="sx-fields">
        <Field
          name="quoteDays"
          label="Báo giá có hiệu lực (ngày)"
          type="number"
          min={1}
          max={365}
          step={1}
          value={now.quoteDays}
          required
        />
        <Field
          name="quoteWarn"
          label="Nhắc trước khi hết hạn (ngày)"
          type="number"
          max={60}
          step={1}
          value={now.quoteWarn}
          required
        />
        <Field
          name="draftDays"
          label="Nháp bị quên sau (ngày)"
          type="number"
          min={1}
          max={365}
          step={1}
          value={now.draftDays}
          required
        />
        <StartDay />
        <Field
          name="quoteNote"
          label="Ghi chú mặc định trên báo giá"
          type="textarea"
          value={now.quoteNote}
        />
        <Field
          name="orderNote"
          label="Ghi chú mặc định trên đơn"
          type="textarea"
          value={now.orderNote}
        />
      </div>
    </Dialog>
  );
}
export function Docs() {
  const m = useSales(),
    form = useForm(),
    now = docsOf(m.db.settings),
    can = m.role === "director";
  return (
    <>
      <SettingHead
        used={[
          ["Báo giá", "crm-quotes"],
          ["Đơn hàng", "crm-orders"],
          ["Chuông", "crm-all", { tab: "Thiết lập", section: "reminders" }],
        ]}
        keys={["docs"]}
        can={can}
      />
      <FactsList
        items={[
          ["Báo giá có hiệu lực", now.quoteDays + " ngày"],
          ["Nhắc trước khi hết hạn", now.quoteWarn + " ngày"],
          ["Nháp bị quên sau", now.draftDays + " ngày"],
          ["Ghi chú báo giá", now.quoteNote || "Để trống"],
          ["Ghi chú đơn", now.orderNote || "Để trống"],
        ]}
      />
      <Upcoming keys={["docs"]} can={can} />
      <EditButton can={can} onClick={form.edit} />
      <RuleHistory keys={["docs"]} />
      {form.open && <DocsForm close={form.close} />}
    </>
  );
}

export function LimitsForm({ close }: Close) {
  const m = useSales(),
    limits = m.db.settings.limits!,
    tier = m.db.settings.creditTier,
    save = useSaveRule(close ?? m.close);
  const waiting = [...m.rows("quote"), ...m.rows("order")].filter(
      (r) => r.status === "Chờ duyệt",
    ).length,
    draft = [...m.rows("quote"), ...m.rows("order")].filter(
      (r) => r.status === "Nháp",
    ).length;
  return (
    <Dialog
      title="Ngưỡng duyệt"
      onClose={close}
      onSave={(f) => {
        const n = (k: string) => (read(f, k) ? Number(read(f, k)) : null);
        save(
          {
            limits: { manager: n("manager"), director: n("director") },
            creditTier: { over: n("over"), late: n("late") },
          },
          f,
          "ngưỡng duyệt",
        );
      }}
    >
      <p role="status">
        {draft} phiếu nháp theo ngưỡng mới khi trình. {waiting} phiếu đang chờ
        duyệt giữ ngưỡng đã gửi.
      </p>
      <div className="sx-fields">
        <Field
          name="manager"
          label="QLKD (%)"
          value={limits.manager ?? ""}
          type="number"
          max={100}
        />
        <Field
          name="director"
          label="Giám đốc (%)"
          type="number"
          max={100}
          value={limits.director ?? ""}
        />
        <Field
          name="over"
          label="QLKD duyệt vượt hạn mức nợ tới (%)"
          type="number"
          max={100}
          value={tier?.over ?? ""}
        />
        <Field
          name="late"
          label="QLKD duyệt nợ quá hạn tới (ngày)"
          type="number"
          step={1}
          value={tier?.late ?? ""}
        />
        <StartDay />
      </div>
      <p>
        Khi để trống, mọi chiết khấu thêm đều cần QLKD duyệt. Hai ngưỡng công nợ
        để trống thì mọi ngoại lệ đều do Giám đốc duyệt.
      </p>
    </Dialog>
  );
}
export function LimitFacts() {
  const m = useSales(),
    limits = m.db.settings.limits!,
    tier = m.db.settings.creditTier;
  return (
    <FactsList
      items={[
        [
          "Ngưỡng QLKD",
          limits.manager === null ? "Chưa đặt" : limits.manager + "%",
        ],
        [
          "Ngưỡng Giám đốc",
          limits.director === null ? "Chưa đặt" : limits.director + "%",
        ],
        [
          "QLKD duyệt vượt hạn mức nợ",
          tier?.over == null ? "Chưa cấu hình" : "Tới " + tier.over + "%",
        ],
        [
          "QLKD duyệt nợ quá hạn",
          tier?.late == null ? "Chưa cấu hình" : "Tới " + tier.late + " ngày",
        ],
      ]}
    />
  );
}
export function Limits() {
  const m = useSales(),
    form = useForm(),
    can = m.role === "director";
  return (
    <>
      <SettingHead
        used={[
          ["Báo giá", "crm-quotes"],
          ["Đơn hàng", "crm-orders"],
          ["Chính sách giá", "crm-pricing-policy", { tab: "Ngưỡng duyệt" }],
        ]}
        keys={["limits", "creditTier"]}
        can={can}
      />
      <LimitFacts />
      <Upcoming keys={["limits", "creditTier"]} can={can} />
      <EditButton can={can} label="Đặt ngưỡng duyệt" onClick={form.edit} />
      <RuleHistory keys={["limits", "creditTier"]} />
      {form.open && <LimitsForm close={form.close} />}
    </>
  );
}

function HoldsForm({ close }: { close: () => void }) {
  const m = useSales(),
    now = holdsOf(m.db.settings),
    save = useSaveRule(close),
    held = heldOrders(m.db, m.today).length;
  return (
    <Dialog
      title="Giữ hàng"
      onClose={close}
      onSave={(f) =>
        save(
          {
            holds: {
              days: Number(read(f, "days")),
              ranks: [
                Number(read(f, "rank1")),
                Number(read(f, "rank2")),
                Number(read(f, "rank3")),
              ],
            },
          },
          f,
          "thời hạn giữ hàng",
        )
      }
    >
      <p role="status">
        {held} đơn đang giữ hàng giữ nguyên hạn cũ. Luật mới tính cho đơn xác
        nhận từ ngày hiệu lực.
      </p>
      <div className="sx-fields">
        <Field
          name="days"
          label="Giữ mặc định (ngày)"
          type="number"
          min={1}
          max={365}
          step={1}
          value={now.days}
          required
        />
        {now.ranks.map((n, i) => (
          <Field
            key={i}
            name={"rank" + (i + 1)}
            label={"Hạng " + rankNames[i + 1] + " thêm (ngày)"}
            type="number"
            max={365}
            step={1}
            value={n}
            required
          />
        ))}
        <StartDay />
      </div>
    </Dialog>
  );
}
export function Holds() {
  const m = useSales(),
    form = useForm(),
    now = holdsOf(m.db.settings),
    can = m.role === "director",
    held = heldOrders(m.db, m.today);
  return (
    <>
      <SettingHead
        used={[
          ["Đơn hàng", "crm-orders"],
          ["Tồn kho", "crm-products", { tab: "Tồn kho" }],
        ]}
        keys={["holds"]}
        can={can}
      />
      <FactsList
        items={[
          ["Giữ mặc định", now.days + " ngày từ lúc xác nhận đơn"],
          ...now.ranks.map((n, i): [string, string] => [
            "Hạng " + rankNames[i + 1],
            now.days + n + " ngày",
          ]),
        ]}
      />
      <p>Hết hạn thì chuông nhắc. Hàng không tự nhả, người bán tự quyết.</p>
      <Upcoming keys={["holds"]} can={can} />
      <EditButton can={can} onClick={form.edit} />
      <h3>Đơn đang giữ hàng · {held.length}</h3>
      {!held.length && <p>Không có đơn nào đang giữ hàng.</p>}
      <div className="st-list">
        {held.slice(0, 20).map(({ order, until, left }) => (
          <div key={order.id}>
            <RecordLink id={order.id} label={order.id + " · " + order.name} />
            <small className={left < 0 ? "red" : undefined}>
              {left < 0 ? "Quá hạn " + -left + " ngày" : "Giữ đến " + vi(until)}
            </small>
          </div>
        ))}
      </div>
      <RuleHistory keys={["holds"]} />
      {form.open && <HoldsForm close={form.close} />}
    </>
  );
}

export function Targets() {
  const m = useSales(),
    form = useForm(),
    can = m.role === "director",
    goals = goalsFor(m.db.settings);
  return (
    <>
      <SettingHead
        used={[
          ["Bàn làm việc", "crm-workspace"],
          ["Báo cáo Mục tiêu", "crm-reports", { tab: "Mục tiêu" }],
        ]}
        keys={["goals", "repGoals"]}
        can={can}
      />
      <FactsList
        items={[
          ["Cả năm", cash(sum(goals, (x) => x))],
          ...goals.map((g, i): [string, string] => [
            "Tháng " + (i + 1),
            cash(g),
          ]),
        ]}
      />
      <EditButton can={can} label="Sửa mục tiêu" onClick={form.edit} />
      {form.open && <GoalsForm close={form.close} />}
    </>
  );
}
export function Ranks() {
  const m = useSales();
  return (
    <>
      <SettingHead
        used={[
          ["Đại lý", "crm-customers", { tab: dealerTab }],
          ["Chính sách giá", "crm-pricing-policy", { tab: rankTab }],
        ]}
        keys={["tiers"]}
        can={m.role === "director"}
        reset={false}
      />
      <RankRules />
    </>
  );
}
export function Service() {
  const m = useSales(),
    form = useForm(),
    now = m.db.settings.service ?? serviceDays,
    can = m.role === "director";
  return (
    <>
      <SettingHead
        used={[
          [
            "Bảo hành và chăm sóc",
            "crm-orders",
            { tab: "Bảo hành & chăm sóc" },
          ],
        ]}
        keys={["service"]}
        can={can}
      />
      <FactsList
        items={[
          ["Phản hồi trong", now.respond + " ngày"],
          ["Xử lý trong", now.resolve + " ngày"],
        ]}
      />
      <EditButton can={can} onClick={form.edit} />
      <RuleHistory keys={["service"]} />
      {form.open && <ServiceSettings close={form.close} />}
    </>
  );
}

const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export function Intake() {
  const m = useSales(),
    form = useForm(),
    now = intakeOf(m.db);
  return (
    <>
      <SettingHead
        used={[
          ["Tiềm năng", "crm-customers", { tab: leadTab }],
          ["Kết nối web", "crm-customers", { tab: connectTab }],
        ]}
        keys={["intake"]}
        can={m.leader}
      />
      <FactsList
        items={[
          ["Trả lời lần đầu", "Trong " + now.minutes + " phút làm việc"],
          ["Giờ làm việc", clock(now.start) + " – " + clock(now.end)],
          ...Object.entries(now.areas).map(([name, list]): [string, string] => [
            name,
            list.join(", ") || "Chưa giao tỉnh nào",
          ]),
          [
            "Áp dụng khi nhập tay, nhập tệp",
            now.manual ? "Có" : "Không, chỉ khách từ web",
          ],
          ["Giữ khách tiềm năng", now.leadMonths + " tháng"],
        ]}
      />
      <EditButton can={m.leader} label="Sửa quy tắc" onClick={form.edit} />
      <RuleHistory keys={["intake"]} />
      {form.open && <IntakeForm close={form.close} />}
    </>
  );
}

export function Scoring() {
  const m = useSales(),
    saved = scoringOf(m.db.settings),
    [rules, edit] = useState(saved.rules),
    [hot, setHot] = useState(String(saved.hot)),
    [warm, setWarm] = useState(String(saved.warm)),
    [tried, pick] = useState("");
  const leads = m.rows("lead"),
    now = { rules, hot: Number(hot), warm: Number(warm) },
    changed = JSON.stringify(now) !== JSON.stringify(saved);
  const count = (s: typeof saved) => {
    const all = { Nóng: 0, Ấm: 0, Lạnh: 0 } as Record<string, number>;
    for (const r of leads) all[scoreOf(r, s).level]++;
    return all;
  };
  const before = count(saved),
    after = count(now);
  const lead = m.db[tried] ?? leads[0],
    result = lead && scoreOf(lead, now);
  const put = (i: number, data: Partial<ScoreRule>) =>
    edit(rules.map((x, k) => (k === i ? { ...x, ...data } : x)));
  return (
    <>
      <SettingHead
        used={[
          ["Tiềm năng", "crm-customers", { tab: leadTab }],
          ["Trung tâm AI", "crm-ai-center"],
        ]}
        keys={["scoring"]}
        can={m.leader}
      />
      <div className="st-list">
        {rules.map((x, i) => (
          <div key={x.id} className="st-rule">
            <label>
              Tên quy tắc
              <input
                value={x.name}
                maxLength={120}
                onChange={(e) => put(i, { name: e.target.value })}
              />
            </label>
            <label>
              Điều kiện
              <select
                value={x.test}
                onChange={(e) =>
                  put(i, { test: e.target.value as ScoreRule["test"] })
                }
              >
                {Object.entries(scoreTests).map(([k, name]) => (
                  <option key={k} value={k}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Thông tin
              <select
                value={x.field}
                onChange={(e) => put(i, { field: e.target.value })}
              >
                {Object.entries(scoreFields).map(([k, name]) => (
                  <option key={k} value={k}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {x.test === "is" && (
              <label>
                Giá trị
                <input
                  value={x.value ?? ""}
                  onChange={(e) => put(i, { value: e.target.value })}
                />
              </label>
            )}
            <label>
              Điểm
              <input
                type="number"
                step={1}
                value={x.points}
                onChange={(e) =>
                  put(i, { points: Math.round(Number(e.target.value)) })
                }
              />
            </label>
            <button
              type="button"
              onClick={() => edit(rules.filter((_, k) => k !== i))}
            >
              Bỏ
            </button>
          </div>
        ))}
      </div>
      <div className="sx-line">
        <button
          type="button"
          onClick={() =>
            edit([
              ...rules,
              {
                id: "r" + (m.revision + 1) + "-" + (rules.length + 1),
                name: "Quy tắc mới",
                field: "email",
                test: "has",
                points: 5,
              },
            ])
          }
        >
          Thêm quy tắc
        </button>
        <label>
          Nóng từ
          <input
            type="number"
            step={1}
            value={hot}
            onChange={(e) => setHot(e.target.value)}
          />
        </label>
        <label>
          Ấm từ
          <input
            type="number"
            step={1}
            value={warm}
            onChange={(e) => setWarm(e.target.value)}
          />
        </label>
      </div>
      <p role="status">
        {leads.length} khách tiềm năng:{" "}
        {Object.keys(before)
          .map(
            (k) =>
              k +
              " " +
              before[k] +
              (after[k] !== before[k] ? " → " + after[k] : ""),
          )
          .join(", ")}
        .
      </p>
      <div className="sx-line">
        <button
          type="button"
          className="customer-button primary"
          disabled={!changed || !m.leader}
          onClick={() => {
            if (now.hot <= now.warm)
              return m.warn("Mức Nóng phải cao hơn mức Ấm.");
            if (rules.some((x) => !x.name.trim()))
              return m.warn("Nhập tên cho từng quy tắc.");
            m.run(
              { id: "settings", action: "save", data: { scoring: now } },
              "Đã lưu cách chấm điểm.",
            );
          }}
        >
          Lưu cách chấm điểm
        </button>
      </div>
      <h3>Thử trên một khách</h3>
      <label className="sx-label">
        Khách tiềm năng
        <select value={lead?.id ?? ""} onChange={(e) => pick(e.target.value)}>
          {leads.slice(0, 200).map((r) => (
            <option key={r.id} value={r.id}>
              {r.id} · {r.name}
            </option>
          ))}
        </select>
      </label>
      {result && (
        <div className="st-list">
          {result.lines.map((x) => (
            <div key={x.id}>
              <span>{x.name}</span>
              <b className={x.points < 0 ? "red" : "green"}>
                {signed(x.points)}
              </b>
            </div>
          ))}
          <div>
            <b>Tổng</b>
            <b>
              {result.points} điểm · {result.level}
            </b>
          </div>
        </div>
      )}
      <RuleHistory keys={["scoring"]} />
    </>
  );
}

function DupesForm({ close }: { close: () => void }) {
  const m = useSales(),
    now = dupesOf(m.db.settings);
  return (
    <Dialog
      title="Chống trùng"
      onClose={close}
      onSave={(f) => {
        const fields = twinFields.filter((k) => f.has(k));
        if (!fields.length)
          throw new FormError({ taxId: "Chọn ít nhất một trường." });
        if (
          m.run(
            {
              id: "settings",
              action: "save",
              data: { dupes: { fields, block: read(f, "block") === "1" } },
            },
            "Đã lưu cách chống trùng.",
          )
        )
          close();
      }}
    >
      <fieldset className="sx-stack">
        <legend>So trùng theo</legend>
        {twinFields.map((k) => (
          <label key={k}>
            <span>
              <input
                type="checkbox"
                name={k}
                defaultChecked={now.fields.includes(k)}
              />{" "}
              {twinLabels[k]}
            </span>
          </label>
        ))}
      </fieldset>
      <Field
        name="block"
        label="Khi trùng"
        value={now.block ? "1" : "0"}
        options={[
          ["0", "Cảnh báo, vẫn cho lưu"],
          ["1", "Chặn, không cho lưu"],
        ]}
        required
      />
      <p>Hồ sơ đang trùng sẵn vẫn sửa được. Chặn chỉ áp dụng khi tạo mới.</p>
    </Dialog>
  );
}
export function Dupes() {
  const m = useSales(),
    form = useForm(),
    now = dupesOf(m.db.settings),
    can = m.role === "director";
  return (
    <>
      <SettingHead
        used={[
          ["Khách hàng", "crm-customers"],
          ["Liên hệ", "crm-contacts"],
          ["Nhập dữ liệu", "crm-all", { tab: "Thiết lập", section: "import" }],
        ]}
        keys={["dupes"]}
        can={can}
      />
      <FactsList
        items={[
          ["So trùng theo", now.fields.map((k) => twinLabels[k]).join(", ")],
          ["Khi trùng", now.block ? "Chặn" : "Cảnh báo, vẫn cho lưu"],
        ]}
      />
      <p>
        Số điện thoại viết liền, có khoảng trắng hay bắt đầu bằng +84 đều được
        xem là một.
      </p>
      <EditButton can={can} onClick={form.edit} />
      <RuleHistory keys={["dupes"]} />
      {form.open && <DupesForm close={form.close} />}
    </>
  );
}

export function Idle() {
  const m = useSales(),
    form = useForm(),
    days = idleOf(m.db.settings),
    can = m.role === "director",
    rows = idleClients(m.db, m.today);
  return (
    <>
      <SettingHead
        used={[["Khách hàng", "crm-customers", { need: "idle" }]]}
        keys={["idle"]}
        can={can}
      />
      <FactsList items={[["Coi là lâu không chăm sóc sau", days + " ngày"]]} />
      <p>
        Tính từ đơn, báo giá hoặc hoạt động đã làm gần nhất. {days} ngày là số
        ví dụ của bản dùng thử.
      </p>
      <EditButton can={can} onClick={form.edit} />
      <h3>Danh sách chia lại · {rows.length} khách</h3>
      {rows.length > 0 && (
        <>
          <div className="st-list">
            {rows.slice(0, 20).map(({ row, idle }) => (
              <div key={row.id}>
                <RecordLink id={row.id} label={row.id + " · " + row.name} />
                <small>
                  {row.rep || "Chưa giao"} ·{" "}
                  {idle === undefined ? "Chưa từng chăm sóc" : idle + " ngày"}
                </small>
              </div>
            ))}
          </div>
          <a
            className="sx-link"
            href={m.href("crm-customers", { need: "idle" })}
          >
            Mở danh sách để giao người khác
          </a>
        </>
      )}
      <RuleHistory keys={["idle"]} />
      {form.open && (
        <Dialog
          title="Khách lâu không chăm sóc"
          onClose={form.close}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: "settings",
                  action: "save",
                  data: { idle: Number(read(f, "idle")) },
                },
                "Đã lưu số ngày.",
              )
            )
              form.close();
          }}
        >
          <IdleBox now={days} />
        </Dialog>
      )}
    </>
  );
}
function IdleBox({ now }: { now: number }) {
  const m = useSales(),
    [n, set] = useState(String(now));
  return (
    <>
      <label className="sx-label">
        Số ngày
        <input
          name="idle"
          type="number"
          min={1}
          max={3650}
          step={1}
          required
          value={n}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <p role="status">
        {Number(n) > 0
          ? idleClients(m.db, m.today, Number(n)).length +
            " khách sẽ vào danh sách chia lại."
          : ""}
      </p>
    </>
  );
}
