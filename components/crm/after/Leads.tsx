import { useEffect, useMemo, useState } from "react";
import { acceptedHandoffs, currentHandoff } from "../../../shared/shell/marketing-data";
import { useSales } from "../useSales";
import { ImportButton } from "../ImportButton";
import {
  Dialog,
  Facts,
  Field,
  Grid,
  Missing,
  NewButton,
  read,
  Tabs,
  Timeline,
  type Column,
  type KPI,
} from "../SalesUI";
import { RecordDialog } from "../record/RecordDialog";
import {
  Activities,
  activityTab,
  Notes,
  noteTab,
  recordCounts,
} from "../record/RecordTabs";
import { reps } from "../../../lib/crm/presentation";
import { buyers, idFor, list, type Row } from "../../../lib/crm/sales-model";
import { cash, ensure, vi } from "../../../lib/crm/sales-calc";
import { type Command } from "../../../lib/crm/sales-store";
import {
  RecordFields,
  useExtraFacts,
  useReadFields,
  useTwinGuard,
} from "../../../shared/record/RecordFields";
import { Combo } from "../../../shared/ui/Combo";
import { Drafted, FormError } from "../../../shared/ui/form";
import { phoneKey } from "../../../shared/data/logic/twins";
import { scoreOf, scoringOf, signed } from "../../../modules/settings/public";
import { checkPerson } from "../record/PersonForms";
import { leadGroup, leadStates } from "../../../lib/crm/sales-after";
import {
  leadColumns,
  leadTab,
  nextSteps,
  parseLeads,
} from "../../../lib/crm/after-view";
import { searchKey } from "../../../lib/crm/customer-demo";
import { ListTabs, StepButtons } from "./AfterSales";
import { Consents, consentTab, WebBrief, WebFacts } from "../web/LeadWeb";
import { connectTab } from "../web/names";
import { dealerTab, isDealer } from "../../../lib/crm/dealers";
import {
  answerState,
  answerText,
  formNames,
  noContact,
  partyNames,
} from "../../../lib/crm/web-view";

const sameContact = (a: Partial<Row>, b: Row) =>
  (!!phoneKey(a.phone) && phoneKey(a.phone) === phoneKey(b.phone)) ||
  (!!a.email && a.email.toLowerCase() === b.email?.toLowerCase());

export function CustomerListTabs({ current = "Khách hàng" }) {
  const m = useSales();
  if (m.params.full && m.db[m.params.view]) return null;
  return (
    <ListTabs
      names={[
        "Khách hàng",
        ...(m.teamOptions && m.leader ? ["Chờ phân công"] : []),
        leadTab,
        dealerTab,
        ...(m.leader ? [connectTab] : []),
      ]}
      current={current}
      counts={{
        "Khách hàng": m.rows("customer").filter((r) => !r.mergedInto).length,
        "Chờ phân công": m.rows("customer").filter((r) => !r.mergedInto && !r.assignedSaleId).length,
        [leadTab]: m.rows("lead").length,
        [dealerTab]: m.rows("customer").filter(isDealer).length,
      }}
    />
  );
}

const answers = [
  ["yes", "Đồng ý"],
  ["no", "Không đồng ý"],
] as const;
function LeadForm({ row }: { row?: Row }) {
  const [turn, next] = useState(0);
  return (
    <Drafted key={turn} id={"lead:" + (row?.id ?? "new")}>
      <LeadBody row={row} again={() => next(turn + 1)} />
    </Drafted>
  );
}
function LeadBody({ row, again }: { row?: Row; again: () => void }) {
  const m = useSales(),
    readAll = useReadFields("lead"),
    guard = useTwinGuard("lead", row?.id);
  // Handing a web lead over needs a reason, so it has its own button.
  const moving = !!row?.web && !!row.rep,
    id = row?.id ?? m.next("lead"),
    last = row?.consents?.some((c) => c.purpose === "contact")
      ? noContact(row)
        ? "no"
        : "yes"
      : "";
  return (
    <Dialog
      title={row ? "Sửa " + row.id : "Thêm tiềm năng"}
      onClose={row ? () => m.set({ edit: "" }, true) : undefined}
      again={!row}
      onSave={(f, more) => {
        const data: Partial<Row> = { ...readAll(f), kind: "lead" };
        data.rep = moving ? row!.rep : m.leader ? read(f, "rep") : reps[0];
        checkPerson(data);
        if (!data.phone && !data.zalo)
          throw new FormError({ phone: "Nhập điện thoại hoặc Zalo." });
        guard(data);
        const cmds: Command[] = [{ id, action: "save", data }],
          said = read(f, "consent");
        // The answer goes to the consent history, which every reminder reads.
        if (said && said !== last)
          cmds.push({
            id,
            action: "consent",
            reason: "Khách trả lời khi nhập hồ sơ",
            data: {
              consents: [
                {
                  purpose: "contact",
                  granted: said === "yes",
                  at: m.now,
                  notice: "",
                },
              ],
            },
          });
        if (!m.run(cmds, "Đã lưu " + id)) return;
        if (more) again();
        else m.set({ view: id, edit: "", op: "" }, true);
      }}
    >
      <RecordFields
        kind="lead"
        row={row}
        self={row?.id}
        slots={{
          rep: (f) => (
            <Field
              name="rep"
              label={f.label}
              options={m.leader ? reps : [reps[0]]}
              disabled={!m.leader || moving}
              hint={
                m.leader && moving
                  ? "Đổi bằng nút Chuyển người phụ trách, kèm lý do."
                  : m.leader && m.db.settings.intake?.manual
                    ? "Để trống thì chia theo quy tắc nhận khách."
                    : undefined
              }
              value={row?.rep ?? (m.leader ? "" : reps[0])}
            />
          ),
          agreed: (f) => (
            <Field
              name="consent"
              label={f.label}
              options={answers}
              value={last}
              hint="Để trống nếu chưa hỏi. Không đồng ý thì không gọi, không nhắn."
            />
          ),
        }}
      />
    </Dialog>
  );
}
// Why a lead has the points it has, rule by rule.
export function Score({ row }: { row: Row }) {
  const m = useSales(),
    s = scoreOf(row, scoringOf(m.db.settings));
  return (
    <section className="sx-box sx-stack" aria-label="Điểm tiềm năng">
      <b>
        {s.points} điểm · {s.level}
      </b>
      {s.lines.length ? (
        <ul>
          {s.lines.map((x) => (
            <li key={x.id}>
              {signed(x.points)} {x.name}
            </li>
          ))}
        </ul>
      ) : (
        <p>Chưa có quy tắc nào khớp.</p>
      )}
    </section>
  );
}
function PasteLeads() {
  const m = useSales(),
    [text, write] = useState(""),
    sheet = parseLeads(text);
  const known = [...m.rows("lead"), ...m.rows("customer")];
  const fresh = sheet.entries.filter(
      (e) => !known.some((r) => sameContact(e, r)),
    ),
    skipped = sheet.entries.length - fresh.length;
  return (
    <Dialog
      wide
      title="Dán tiềm năng từ Excel"
      save={"Nhập " + fresh.length + " dòng"}
      onSave={(f) => {
        ensure(!sheet.errors.length, "Sửa các dòng lỗi trước khi nhập.");
        ensure(fresh.length, "Chưa có dòng mới để nhập.");
        const first = Number(m.next("lead").slice(3)),
          rep = m.leader ? read(f, "rep") : reps[0];
        if (
          m.run(
            fresh.map((data, i) => ({
              id: idFor("TN-", first + i),
              action: "save" as const,
              data: { ...data, kind: "lead" as const, rep },
            })),
            "Đã thêm " + fresh.length + " tiềm năng.",
          )
        )
          m.close();
      }}
    >
      <p>Thứ tự cột: {leadColumns.join(" · ")}</p>
      <label className="sx-label">
        Dữ liệu Excel
        <textarea
          required
          rows={6}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      {m.leader && <Field name="rep" label="Giao cho" options={reps} />}
      {sheet.errors.map((e) => (
        <p key={e} className="red">
          {e}
        </p>
      ))}
      {!!text.trim() && (
        <p role="status">
          Sẽ nhập {fresh.length} dòng
          {skipped ? ", bỏ qua " + skipped + " dòng trùng hồ sơ đang có" : ""}.
        </p>
      )}
      {fresh.slice(0, 20).map((e, i) => (
        <p key={i}>
          {[e.name, e.phone, e.email, e.org, e.city]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ))}
    </Dialog>
  );
}
const waitingForMarketing = "Chờ bổ sung hoặc nhận lại phiếu Marketing đúng người trước khi chuyển.";
function useMarketingChecks(role: string, enabled: boolean, view: string) {
  const [checked, set] = useState<{role:string; owners?:Map<string,string>}>();
  useEffect(() => {
    if (!enabled) return;
    let seq = 0;
    const refresh = async () => {
      const request = ++seq;
      try {
        const tickets = await acceptedHandoffs(role);
        const owners = new Map(tickets.map(t => ["MKT-V10-" + t.id, t.owner]));
        if (request === seq) set({role, owners});
      } catch {
        if (request === seq) set({role});
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { ++seq; window.removeEventListener("focus", refresh); };
  }, [enabled, role, view]);
  return (row: Row) => {
    if (!row.active || !row.id.startsWith("MKT-V10-")) return "";
    if (checked?.role !== role) return "Đang kiểm tra phiếu Marketing…";
    if (!checked.owners) return "Chưa đọc được phiếu Marketing.";
    if (row.rep && checked.owners.get(row.id) === row.rep) return "";
    return row.status === "Đã chuyển" ? "Đã chuyển · Đối chiếu Marketing" : "Chờ bổ sung từ Marketing";
  };
}

function Convert({ row, close }: { row: Row; close: () => void }) {
  const m = useSales();
  const alike = (c: Row) =>
    sameContact(row, c) || searchKey(c.name) === searchKey(row.org || row.name);
  const clients = m
    .rows("customer")
    .filter((c) => c.active && !c.mergedInto)
    .sort((a, b) => Number(alike(b)) - Number(alike(a)));
  const matches = clients.filter(alike);
  const [customer, pick] = useState(row.customer ?? (matches.length === 1 ? matches[0].id : ""));
  return (
    <Dialog
      title={"Chuyển " + row.id + " thành khách"}
      save="Chuyển"
      onClose={close}
      onSave={async (f) => {
        let marketingTicket;
        if (row.id.startsWith("MKT-V10-")) {
          try {
            marketingTicket = await currentHandoff(row.id, m.role);
          } catch {
            m.warn("Chưa đọc được phiếu Marketing. Chưa chuyển hồ sơ.");
            return;
          }
          if (!marketingTicket || marketingTicket.owner !== row.rep) {
            m.warn(waitingForMarketing);
            close();
            return;
          }
        }
        if (
          m.run(
            {
              id: row.id,
              action: "convert",
              marketingTicket,
              data: {
                // Empty means a new customer, even when the lead was linked before.
                customer,
                ...(customer ? {} : { group: read(f, "group") }),
                ...(read(f, "site") ? { site: read(f, "site") } : {}),
              },
            },
            "Đã chuyển " + row.id + " thành khách, liên hệ và cơ hội.",
          )
        )
          close();
      }}
    >
      <Combo
        label="Khách hàng"
        value={customer}
        onPick={pick}
        options={[
          ["", "Tạo khách mới: " + (row.org || row.name)],
          ...clients.map(
            (c) =>
              [
                c.id,
                (alike(c) ? "Có thể trùng · " : "") +
                  [c.name, c.id, c.phone, c.taxId].filter(Boolean).join(" · "),
              ] as const,
          ),
        ]}
      />
      {matches.length > 1 && <p className="red">Có nhiều hồ sơ tương tự. Kiểm tra số điện thoại và email trước khi chọn khách.</p>}
      {!customer && (
        <Field
          name="group"
          label="Nhóm khách"
          options={buyers}
          value={leadGroup(row) ?? ""}
          required
        />
      )}
      {row.web?.project && (
        <Field
          name="site"
          label="Công trình"
          options={[
            ...(row.city
              ? [["new", "Tạo mới: " + row.web.project] as const]
              : []),
            ...m
              .rows("site")
              .map((x) => [x.id, x.id + " · " + x.name] as const),
          ]}
          value={row.city ? "new" : ""}
        />
      )}
      <p>
        Một lần lưu tạo liên hệ {row.name} và một cơ hội ở bước Tiếp nhận
        {customer ? ", gắn vào khách đã chọn" : ", kèm hồ sơ khách mới"}. Hoạt
        động đã ghi được chuyển theo.
      </p>
    </Dialog>
  );
}
function LeadDetail({ row: r, blocked }: { row: Row; blocked: string }) {
  const m = useSales(),
    section = m.params.section || "Thông tin",
    [converting, convert] = useState(false),
    [assigning, assign] = useState(false),
    own = useExtraFacts(r),
    turned = r.status === "Đã chuyển";
  const ready = !blocked && nextSteps(r, m.role).some((s) => s.action === "convert");
  return (
    <RecordDialog
      row={blocked ? { ...r, status: blocked } : r}
      title={r.id + " · " + r.name}
      bar={
        !turned &&
        r.active && (
          <>
            <button type="button" onClick={() => m.set({ edit: "1" })}>
              Sửa
            </button>
            {m.leader && (
              <button type="button" onClick={() => assign(true)}>
                {r.rep ? "Chuyển người phụ trách" : "Giao phụ trách"}
              </button>
            )}
            {ready && (
              <button
                type="button"
                className="customer-button primary"
                onClick={() => convert(true)}
              >
                Chuyển thành khách
              </button>
            )}
          </>
        )
      }
    >
      <Tabs
        names={[
          "Thông tin",
          ...(r.web ? [consentTab] : []),
          activityTab,
          noteTab,
          "Lịch sử",
        ]}
        param="section"
        counts={recordCounts(m, r)}
      />
      {section === consentTab && r.web ? (
        <Consents row={r} />
      ) : section === activityTab ? (
        <Activities row={r} />
      ) : section === noteTab ? (
        <Notes row={r} />
      ) : section === "Lịch sử" ? (
        <Timeline id={r.id} />
      ) : (
        <>
          {blocked && <p role="status" className="gold">{blocked}</p>}
          {turned ? (
            <div className="sx-line">
              {(
                [
                  ["crm-customers", r.customer],
                  ["crm-contacts", r.contact],
                  ["crm-deals", r.deal],
                ] as const
              ).map(
                ([page, id]) =>
                  id &&
                  m.db[id] && (
                    <a
                      key={id}
                      className="sx-link"
                      href={m.href(page, { view: id })}
                    >
                      {id} · {m.db[id].name}
                    </a>
                  ),
              )}
            </div>
          ) : !r.active ? (
            <p>Dữ liệu cá nhân của khách này đã xóa.</p>
          ) : (
            <>
              <WebBrief row={r} />
              <h3>Chuyển trạng thái</h3>
              <div className="sx-line">
                {!blocked && <StepButtons row={r} skip={["convert"]} />}
              </div>
              {!r.rep && (
                <p className="gold">
                  Phân công người phụ trách trước khi chuyển thành khách.
                </p>
              )}
            </>
          )}
          <Facts
            items={[
              ["Trạng thái", blocked || r.status],
              ["Nhu cầu", r.note],
              ["Điện thoại", r.phone],
              ["Zalo", r.zalo],
              ["Email", r.email],
              ["Tổ chức", r.org],
              ["Công trình", r.place],
              ["Phường/xã", r.ward],
              ["Sản phẩm quan tâm", r.interest],
              ["Xưng hô", r.salute],
              ["Chức danh", r.position || r.job],
              ["Mã số thuế", r.taxId],
              ["Đối tượng", r.party],
              ["Chiến dịch", r.campaign],
              ["Loại công trình", r.building],
              ["Hệ cửa quan tâm", r.system],
              ["Diện tích", r.size ? r.size + " m²" : ""],
              ["Ngân sách dự kiến", r.budget ? cash(r.budget) : ""],
              ["Thời điểm cần hàng", r.timing],
              ["Nguồn", r.source],
              ["Tỉnh/thành", r.city],
              ["Mã bên ngoài", r.external],
              ...(noContact(r)
                ? ([["Liên hệ", "Khách không đồng ý liên hệ"]] as [
                    string,
                    string,
                  ][])
                : []),
              ...own,
              ...(r.reason
                ? ([["Lý do", r.reason]] as [string, string][])
                : []),
              ["Ngày tạo", vi(r.date)],
              ...(r.handled
                ? ([["Ngày chuyển", vi(r.handled)]] as [string, string][])
                : []),
            ]}
          />
          {r.active && !turned && <Score row={r} />}
          {r.web && <WebFacts row={r} />}
        </>
      )}
      {converting && <Convert row={r} close={() => convert(false)} />}
      {assigning && <Assign rows={[r]} close={() => assign(false)} />}
    </RecordDialog>
  );
}
function Assign({ rows, close }: { rows: Row[]; close: () => void }) {
  const m = useSales(),
    moved = rows.some((x) => x.web && x.rep);
  return (
    <Dialog
      title={"Phân công " + rows.length + " tiềm năng"}
      onClose={close}
      onSave={(f) => {
        if (
          m.run(
            rows.map((x) => ({
              id: x.id,
              action: "assign" as const,
              rep: read(f, "rep"),
              reason: read(f, "reason"),
            })),
            "Đã phân công.",
          )
        )
          close();
      }}
    >
      <Field name="rep" label="Phụ trách" options={reps} required />
      <Field
        name="reason"
        type="textarea"
        label="Lý do"
        required={moved}
        hint={moved ? "Có khách web đang có người phụ trách." : undefined}
      />
    </Dialog>
  );
}
export function Leads() {
  const m = useSales(),
    p = m.params,
    r = m.db[p.view],
    rows = m.rows("lead").reverse(),
    [assigning, assign] = useState<Row[]>();
  const check = useMarketingChecks(m.role, rows.some(row => row.id.startsWith("MKT-V10-")), p.view);
  const owner: Column = ["Phụ trách", (x) => x.rep || "Chưa giao"],
    state: Column = ["Trạng thái", (x) => check(x) || x.status],
    source: Column = ["Nguồn", (x) => x.source || "—"],
    city: Column = ["Tỉnh/thành", (x) => x.city || "—"];
  // Worked out once for the list: every filter and search reads them again.
  const { db, now, sameContact: same } = m;
  const labels = useMemo(
    () =>
      new Map(
        list(db, "lead").map((x) => {
          const twin = x.web && !x.customer ? same(x) : undefined;
          return [
            x.id,
            {
              wait: answerText(db, x, now),
              state: answerState(db, x, now),
              twin: twin && twin.seen.length + twin.hidden > 0 ? "Trùng" : "—",
            },
          ];
        }),
      ),
    // The lookup only changes together with the records.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, now],
  );
  const channel: Column = ["Kênh", (x) => (x.web ? "Từ web" : x.id.startsWith("MKT-V10-") ? "Marketing" : "Nhập tay")],
    form: Column = ["Biểu mẫu", (x) => (x.web ? formNames[x.web.form] : "—")],
    party: Column = ["Đối tượng", (x) => partyNames[x.web?.party ?? ""] ?? "—"],
    answer: Column = ["Phản hồi", (x) => labels.get(x.id)?.state ?? "—"];
  const heat: Column = [
    "Mức độ",
    (x) => (x.active ? scoreOf(x, scoringOf(db.settings)).level : "—"),
  ];
  const metric = (s: string): KPI => [
    s,
    rows.filter((x) => x.status === s).length,
    (x) => x.status === s,
  ];
  return (
    <>
      <Grid
        own="lead"
        title="Danh sách tiềm năng"
        rows={rows}
        cols={[
          ["Tên", (x) => x.name],
          ["Mã", (x) => x.id],
          ["Điện thoại", (x) => x.phone || "—"],
          ["Tổ chức", (x) => x.org || "—"],
          ["Nhu cầu", (x) => x.note || "—"],
          source,
          city,
          state,
          owner,
          ["Thời gian chờ", (x) => labels.get(x.id)?.wait ?? "—"],
          form,
          party,
          ["Nhãn", (x) => labels.get(x.id)?.twin ?? "—"],
          heat,
        ]}
        arrange={[0, 4, 5, 9, 8, 7, 13, 12, 10, 11, 6, 1, 2, 3]}
        filters={[
          state,
          heat,
          source,
          city,
          owner,
          channel,
          form,
          party,
          answer,
        ]}
        metrics={leadStates.slice(0, 4).map(metric)}
        before={<><CustomerListTabs current={leadTab} /><p className="sx-line">Tổng {rows.length} tiềm năng · Không phù hợp {rows.filter(x => x.status === "Không phù hợp").length} (ngoài bốn nhóm trên)</p></>}
        tools={
          <>
            <ImportButton kind="lead" />
            <NewButton label="Thêm tiềm năng" />
          </>
        }
        bulk={
          m.leader
            ? (chosen) => (
                <button
                  type="button"
                  onClick={() => {
                    const open = chosen.filter(
                      (x) => x.active && x.status !== "Đã chuyển",
                    );
                    if (open.length) assign(open);
                    else
                      m.warn(
                        "Các phiếu đã chọn đều đã chuyển thành khách hoặc đã xóa dữ liệu.",
                      );
                  }}
                >
                  Giao phụ trách
                </button>
              )
            : undefined
        }
      />
      {assigning ? (
        <Assign rows={assigning} close={() => assign(undefined)} />
      ) : p.op === "paste" ? (
        <PasteLeads />
      ) : p.view === "new" ? (
        <LeadForm />
      ) : r?.kind === "lead" ? (
        p.edit && r.status !== "Đã chuyển" ? (
          <LeadForm row={r} />
        ) : (
          <LeadDetail row={r} blocked={check(r)} />
        )
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}
