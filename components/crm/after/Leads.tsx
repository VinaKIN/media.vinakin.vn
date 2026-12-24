import { useMemo, useState } from "react";
import { useSales } from "../useSales";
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
import { ensure, vi } from "../../../lib/crm/sales-calc";
import { leadStates } from "../../../lib/crm/sales-after";
import {
  leadColumns,
  leadTab,
  nextSteps,
  parseLeads,
} from "../../../lib/crm/after-view";
import { parseCustomer, searchKey } from "../../../lib/crm/customer-demo";
import { ListTabs, StepButtons } from "./AfterSales";
import { Consents, consentTab, WebBrief, WebFacts } from "../web/LeadWeb";
import { connectTab } from "../web/names";
import { dealerTab, isDealer } from "../../../lib/crm/dealers";
import {
  answerState,
  answerText,
  formNames,
  partyNames,
} from "../../../lib/crm/web-view";

const digits = (v?: string) => v?.replace(/\D/g, "") ?? "";
const sameContact = (a: Partial<Row>, b: Row) =>
  (!!digits(a.phone) && digits(a.phone) === digits(b.phone)) ||
  (!!a.email && a.email.toLowerCase() === b.email?.toLowerCase());

export function CustomerListTabs({ current = "Khách hàng" }) {
  const m = useSales();
  if (m.params.full && m.db[m.params.view]) return null;
  return (
    <ListTabs
      names={[
        "Khách hàng",
        leadTab,
        dealerTab,
        ...(m.leader ? [connectTab] : []),
      ]}
      current={current}
      counts={{
        "Khách hàng": m.rows("customer").filter((r) => !r.mergedInto).length,
        [leadTab]: m.rows("lead").length,
        [dealerTab]: m.rows("customer").filter(isDealer).length,
      }}
    />
  );
}

function LeadForm({ row }: { row?: Row }) {
  const m = useSales(),
    [warned, warn] = useState("");
  // Handing a web lead over needs a reason, so it has its own button.
  const moving = !!row?.web && !!row.rep;
  return (
    <Dialog
      title={row ? "Sửa " + row.id : "Thêm tiềm năng"}
      onClose={row ? () => m.set({ edit: "" }, true) : undefined}
      onSave={(f) => {
        const get = (k: string) => read(f, k);
        const data: Partial<Row> = { kind: "lead" };
        for (const k of "name phone zalo email org job source note city external".split(
          " ",
        ))
          Object.assign(data, { [k]: get(k) });
        data.rep = moving ? row!.rep : m.leader ? get("rep") : reps[0];
        const ok = parseCustomer({
          name: data.name,
          phone: data.phone,
          email: data.email,
        });
        ensure(
          ok.success,
          ok.error?.issues[0]?.message ?? "Kiểm tra thông tin.",
        );
        const twin = [...m.rows("lead"), ...m.rows("customer")].find(
            (r) => r.id !== row?.id && sameContact(data, r),
          ),
          token = data.phone + "|" + data.email;
        if (twin && warned !== token) {
          warn(token);
          throw Error(
            "Có thể trùng " + twin.id + ". Kiểm tra trước khi bấm lưu lần nữa.",
          );
        }
        const id = row?.id ?? m.next("lead");
        if (m.run({ id, action: "save", data }, "Đã lưu " + id))
          m.set({ view: id, edit: "", op: "" }, true);
      }}
    >
      <div className="sx-fields">
        <Field name="name" label="Tên" value={row?.name} required />
        <Field name="phone" type="tel" label="Điện thoại" value={row?.phone} />
        <Field name="zalo" label="Zalo" value={row?.zalo} />
        <Field name="email" type="email" label="Email" value={row?.email} />
        <Field name="org" label="Tổ chức" value={row?.org} />
        <Field name="job" label="Chức danh" value={row?.job} />
        <Field name="source" label="Nguồn" value={row?.source} />
        <Field name="city" label="Tỉnh/thành" value={row?.city} />
        <Field
          name="rep"
          label="Phụ trách"
          options={m.leader ? reps : [reps[0]]}
          disabled={!m.leader || moving}
          hint={
            m.leader && moving
              ? "Đổi bằng nút Chuyển người phụ trách, kèm lý do."
              : undefined
          }
          value={row?.rep ?? (m.leader ? "" : reps[0])}
        />
        <Field
          name="external"
          label="Mã bên ngoài"
          value={row?.external}
          hint="Mã từ website hoặc hệ thống khác, nếu có."
        />
      </div>
      <Field name="note" type="textarea" label="Nhu cầu" value={row?.note} />
    </Dialog>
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
function Convert({ row, close }: { row: Row; close: () => void }) {
  const m = useSales();
  const alike = (c: Row) =>
    sameContact(row, c) || searchKey(c.name) === searchKey(row.org || row.name);
  const clients = m
    .rows("customer")
    .filter((c) => c.active && !c.mergedInto)
    .sort((a, b) => Number(alike(b)) - Number(alike(a)));
  const [customer, pick] = useState(
    row.customer ?? clients.find(alike)?.id ?? "",
  );
  return (
    <Dialog
      title={"Chuyển " + row.id + " thành khách"}
      save="Chuyển"
      onClose={close}
      onSave={(f) => {
        if (
          m.run(
            {
              id: row.id,
              action: "convert",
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
      <label className="sx-label">
        Khách hàng
        <select value={customer} onChange={(e) => pick(e.target.value)}>
          <option value="">Tạo khách mới: {row.org || row.name}</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {alike(c) ? "Có thể trùng · " : ""}
              {c.id} · {c.name}
            </option>
          ))}
        </select>
      </label>
      {!customer && (
        <Field
          name="group"
          label="Nhóm khách"
          options={buyers}
          value="Doanh nghiệp"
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
function LeadDetail({ row: r }: { row: Row }) {
  const m = useSales(),
    section = m.params.section || "Thông tin",
    [converting, convert] = useState(false),
    [assigning, assign] = useState(false),
    turned = r.status === "Đã chuyển";
  const ready = nextSteps(r, m.role).some((s) => s.action === "convert");
  return (
    <RecordDialog
      row={r}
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
                <StepButtons row={r} skip={["convert"]} />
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
              ["Trạng thái", r.status],
              ["Nhu cầu", r.note],
              ["Điện thoại", r.phone],
              ["Zalo", r.zalo],
              ["Email", r.email],
              ["Tổ chức", r.org],
              ["Chức danh", r.job],
              ["Nguồn", r.source],
              ["Tỉnh/thành", r.city],
              ["Mã bên ngoài", r.external],
              ...(r.reason
                ? ([["Lý do", r.reason]] as [string, string][])
                : []),
              ["Ngày tạo", vi(r.date)],
              ...(r.handled
                ? ([["Ngày chuyển", vi(r.handled)]] as [string, string][])
                : []),
            ]}
          />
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
  const owner: Column = ["Phụ trách", (x) => x.rep || "Chưa giao"],
    state: Column = ["Trạng thái", (x) => x.status],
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
  const channel: Column = ["Kênh", (x) => (x.web ? "Từ web" : "Nhập tay")],
    form: Column = ["Biểu mẫu", (x) => (x.web ? formNames[x.web.form] : "—")],
    party: Column = ["Đối tượng", (x) => partyNames[x.web?.party ?? ""] ?? "—"],
    answer: Column = ["Phản hồi", (x) => labels.get(x.id)?.state ?? "—"];
  const metric = (s: string): KPI => [
    s,
    rows.filter((x) => x.status === s).length,
    (x) => x.status === s,
  ];
  return (
    <>
      <Grid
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
        ]}
        arrange={[0, 4, 5, 9, 8, 7, 12, 10, 11, 6, 1, 2, 3]}
        filters={[state, source, city, owner, channel, form, party, answer]}
        metrics={leadStates.slice(0, 4).map(metric)}
        before={<CustomerListTabs current={leadTab} />}
        tools={
          <>
            <button type="button" onClick={() => m.set({ op: "paste" })}>
              Dán từ Excel
            </button>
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
          <LeadDetail row={r} />
        )
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}
