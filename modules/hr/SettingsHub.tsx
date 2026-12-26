import { CrmAvailability } from "./CrmAvailability";
import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  FileSpreadsheet,
  Fingerprint,
  History,
  Link2,
  MonitorCog,
  Search,
  ShieldCheck,
  Trash2,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Avatar, Drawer, Empty, Grid, Panel, useHr } from "./ui";
import { SystemEditor } from "./SystemEditor";
import { ArchivePanel } from "./ArchivePanel";
import { TrialBackup, ConnectPanel } from "./OperationsPanel";
import { AccountEditor, ProfileEditor } from "./AccessPanel";
import { accessFor, scopeText } from "./logic/access";
import { actions, matrix, scopes } from "./logic/role-matrix";
import { organs, kinds, roles, reminderOptions, type Role, type Reminder } from "./types";
import { stamp, roleOf, vietnam } from "./logic/calendar";
import { sections, isRule, type Section } from "./logic/settings";
import { fold } from "./logic/import";
import { permitted, sourceKeys, sources, type Source } from "./logic/workbook";
import { downloadTemplate } from "./ImportWizard3Step";
import { RulePage } from "./PolicyEditor";
import { TemplateCenter } from "./Templates";
import { Settings } from "./Reports";

const icons: Record<Section, LucideIcon> = {
  attendance: Fingerprint,
  overtime: Clock3,
  leave: CalendarDays,
  punctuality: History,
  requests: ClipboardList,
  templates: FileSpreadsheet,
  users: UsersRound,
  roles: ShieldCheck,
  connections: Link2,
  system: MonitorCog,
  reminders: BellRing,
  trash: Trash2,
};
const clusters: [string, Section[]][] = [
  ["Công và đơn từ", ["attendance", "overtime", "leave", "punctuality", "requests", "templates"]],
  ["Quản trị", ["users", "roles", "connections", "system"]],
  ["Cá nhân", ["reminders", "trash"]],
];
const synonyms: Partial<Record<Section, string>> = {
  attendance: "vào ra gps vị trí kho xưởng công trình văn phòng bán kính ca máy thiết bị",
  overtime: "tăng ca OT hệ số",
  leave: "phép năm không lương kết hôn ngày lễ",
  punctuality: "đi muộn dung sai phút",
  requests: "duyệt công tác đề xuất từ xa",
  templates: "excel tải mẫu nhập",
  users: "tài khoản nhân viên",
  roles: "quyền",
  connections: "crm đồng bộ",
  system: "nhật ký lịch sử màu",
  trash: "khôi phục nháp",
};
export function SettingsHub({ palette }: { palette: ReactNode }) {
  const { filter, page, go, me, db, hr } = useHr();
  const subpage = page === "devices" || page === "audit";
  const [q, search] = useState("");
  const active = Object.hasOwn(sections, filter.status) ? (filter.status as Section) : undefined;
  const groups = clusters
    .map(([name, keys]) => ({
      name,
      keys: keys.filter((k) => fold(sections[k] + " " + (synonyms[k] ?? "")).includes(fold(q))),
    }))
    .filter((g) => g.keys.length);
  const selected = active ?? "attendance";
  const count = db.bin?.filter((x) => x.form.employee === me.id).length ?? 0;
  const open = (k: Section) => {
    search("");
    go("settings", { status: k });
  };
  return (
    <div className="hs-hub" data-detail={!!active || subpage}>
      <nav className="h-box hs-nav" aria-label="Danh mục thiết lập">
        <label>
          <Search size={16} />
          <input
            type="search"
            value={q}
            onChange={(e) => search(e.target.value)}
            aria-label="Tìm thiết lập"
            placeholder="Tìm thiết lập…"
          />
        </label>
        {!groups.length && <Empty>Không có mục phù hợp.</Empty>}
        {groups.map(({ name, keys }) => (
          <div key={name}>
            <h4>{name}</h4>
            {keys.map((k) => {
              const Icon = icons[k];
              return (
                <button
                  key={k}
                  aria-current={!subpage && selected === k ? "page" : undefined}
                  onClick={() => open(k)}
                >
                  <Icon size={17} />
                  <span>{sections[k]}</span>
                  {k === "trash" && count > 0 ? <b>{count}</b> : <ChevronRight size={14} />}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <section className="hs-detail h-stack" key={selected}>
        <button className="hs-back" onClick={() => go("settings")}>
          <ArrowLeft size={16} /> Tất cả thiết lập
        </button>
        {subpage ? (
          <Settings />
        ) : isRule(selected) ? (
          <RulePage section={selected} />
        ) : (
          <Panel title={sections[selected]}>
            <div className="hs-body">
              {selected === "templates" && (
                <TemplateCenter>
                  <Templates />
                </TemplateCenter>
              )}
              {selected === "users" && <Users />}
              {selected === "roles" && <Roles />}
              {selected === "connections" && <Connections />}
              {selected === "system" && <System palette={palette} />}
              {selected === "reminders" && <Reminders />}
              {selected === "trash" && <Bin />}
            </div>
          </Panel>
        )}
        <div className="hs-foot">
          <ShieldCheck size={15} />{" "}
          {hr
            ? "Nhân sự · Chỉ thay đổi dữ liệu mẫu trên trình duyệt này"
            : "Giám đốc · Chỉ xem quy định chung"}
        </div>
      </section>
    </div>
  );
}
function Templates() {
  const { today, role, show } = useHr();
  const [search, set] = useState("");
  const allowed = sourceKeys.filter((k) => permitted(k, role));
  const list = allowed.filter((k) => fold(sources[k] + " " + k).includes(fold(search)));
  return (
    <>
      <p>Tải mẫu theo nghiệp vụ hoặc tải trọn bộ. Kiểm tra từng dòng trong Nhập Excel trước khi ghi.</p>
      <div className="h-wrap">
        <button className="h-main" onClick={() => downloadTemplate(today)}>
          <Download size={16} /> Tải mẫu tổng hợp
        </button>
        <button onClick={() => show({ type: "batches" })}>Lịch sử nhập</button>
      </div>
      <input
        type="search"
        aria-label="Tìm biểu mẫu"
        placeholder="Tìm biểu mẫu, ví dụ phân công…"
        value={search}
        onChange={(e) => set(e.target.value)}
      />
      {list.map((k) => (
        <div key={k} className="hs-line">
          <div>
            <b>{sources[k]}</b>
            <small>{k}</small>
          </div>
          <button aria-label={"Tải mẫu " + sources[k]} onClick={() => downloadTemplate(today, k)}>
            <Download size={15} /> Mẫu
          </button>
          <button aria-label={"Nhập " + sources[k]} onClick={() => show({ type: "import", id: k })}>
            Nhập
          </button>
        </div>
      ))}
      {!list.length && <Empty>Không tìm thấy mẫu phù hợp.</Empty>}
    </>
  );
}
function Users() {
  const { db, staff, hr, go, show, today } = useHr();
  const [term, set] = useState(""),
    [org, choose] = useState("");
  const people = (hr ? db.employees : staff).filter(
    (p) =>
      (!org || p.org === org) &&
      fold([p.id, p.name, p.code, p.title, roles[roleOf(p.id)]].join(" ")).includes(fold(term)),
  );
  return (
    <>
      {hr && <AccountEditor />}
      <p>Hồ sơ dùng chung với phân ca, phân công công trình và đăng ký máy.</p>
      <div className="h-wrap">
        {hr && (
          <button className="h-main" onClick={() => show({ type: "staff" })}>
            Thêm nhân sự
          </button>
        )}
        <button onClick={() => go("devices")}>Thiết bị</button>
        <button onClick={() => go("people")}>Danh sách nhân sự</button>
      </div>
      <div className="hs-search">
        <input
          type="search"
          aria-label="Tìm người dùng"
          placeholder="Tên, mã, vai trò…"
          value={term}
          onChange={(e) => set(e.target.value)}
        />
        <select aria-label="Lọc đơn vị" value={org} onChange={(e) => choose(e.target.value)}>
          <option value="">Tất cả đơn vị</option>
          {Object.entries(organs).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <small>{people.length} hồ sơ · Chọn một người để xem chi tiết</small>
      {people.slice(0, 20).map((p) => (
        <button className="h-line" key={p.id} onClick={() => show({ type: "staff", id: p.id })}>
          <Avatar p={p} />
          <div>
            <b>
              {p.name} · {p.id}
            </b>
            <small>
              {organs[p.org]} · {roles[roleOf(p.id)]} · {scopeText[accessFor(db, p.id).scope]}
            </small>
            <small>
              {p.device} ·{" "}
              {accessFor(db, p.id).locked
                ? "Tạm khóa"
                : p.active && (!p.left || p.left > today)
                  ? "Đang hoạt động"
                  : "Đã nghỉ"}{" "}
              · Lần thao tác gần nhất{" "}
              {db.log.findLast((x) => x.actor_id === p.id)?.created_at
                ? vietnam(db.log.findLast((x) => x.actor_id === p.id)!.created_at)
                : "chưa ghi nhận"}
            </small>
          </div>
          <ChevronRight size={16} />
        </button>
      ))}
      {people.length > 20 && <button onClick={() => go("people")}>Xem đầy đủ trong Nhân sự</button>}
      {!people.length && <Empty>Không có hồ sơ phù hợp.</Empty>}
    </>
  );
}
const descriptions: Record<Role, string> = {
  employee: "Chấm công cá nhân, ghi nhật ký, tạo đơn và xác nhận công.",
  manager: "Duyệt cho đội phụ trách, xác minh mốc và bàn giao khi vắng mặt.",
  hr: "Quản lý hồ sơ, phân ca, chỉnh quy định mẫu, chốt và xuất công.",
  accountant: "Duyệt công tác theo cấp, đối chiếu và nhận công đã khóa để lập lương.",
  director: "Duyệt theo cấp, kiểm tra thiết bị và xuất bảng công đã khóa.",
};
function Roles() {
  const { staff, show, role } = useHr();
  const [view, pick] = useState<Role>(role);
  const example = staff.find((p) => roleOf(p.id) === view);
  return (
    <>
      <label>
        Vai trò gốc
        <select value={view} onChange={(e) => pick(e.target.value as Role)}>
          {(Object.keys(roles) as Role[]).map((k) => (
            <option key={k} value={k}>
              {roles[k]} · {staff.filter((p) => roleOf(p.id) === k).length} người
            </option>
          ))}
        </select>
      </label>
      <div className="h-note">
        <b>{scopes[view]}</b> · {descriptions[view]}
      </div>
      <Grid
        heads={["Chức năng", ...actions]}
        rows={Object.entries(matrix(view)).map(([title, rights]) => [
          title,
          ...actions.map((a) => (rights.includes(a) ? "Có" : "—")),
        ])}
      />
      <small>
        Quyền duyệt chỉ dùng ở bước được phân công và không được tự duyệt. Chỉ xóa mềm nháp cá nhân chưa gửi.
        Bảng công đã khóa không được mở lại.
      </small>
      {role === "hr" && <ProfileEditor key={view} base={view} />}
      <button disabled={!example} onClick={() => show({ type: "roles", id: view })}>
        Xem như vai trò này <ArrowRight size={15} />
      </button>
    </>
  );
}
function Connections() {
  const { portable, show, db, role } = useHr();
  const links = (db.sites ?? []).filter((s) => {
    const l = db.siteLinks?.findLast((x) => x.site === s.id);
    return l && (l.order || l.customer || l.deal);
  });
  const data: [string, string, Source][] = [
    ["Dữ liệu nhân viên", "Đối chiếu hồ sơ, tổ đội và mã chấm công.", "NHAN_VIEN"],
    ["Phân công lắp đặt", "Nối mã nhân viên với điểm và hạng mục.", "PHAN_CONG"],
    ["Đối chiếu chấm công", "So sánh giờ máy với mốc Vào/Ra. Giữ bản gốc.", "DOI_CHIEU"],
  ];
  return (
    <>
      <p>Dữ liệu mẫu trên máy. Chưa kết nối máy chủ nhân sự, máy chấm công hoặc MISA.</p>
      <ConnectPanel />
      <CrmAvailability />
      <div className="hs-line">
        <div>
          <b>Công trình và CRM Kinh doanh</b>
          <p>
            {links.length}/{db.sites?.length ?? 0} điểm đã đối chiếu mã. Chỉ xuất tổng nhân công của điểm có
            mã đơn được xác minh.
          </p>
        </div>
        <button onClick={() => show({ type: "projects" })}>Xem điểm</button>
      </div>
      {data.map(([name, text, s]) => (
        <div className="hs-line" key={s}>
          <div>
            <b>{name}</b>
            <p>{text}</p>
          </div>
          {permitted(s, role) && <button onClick={() => show({ type: "import", id: s })}>Nhập Excel</button>}
        </div>
      ))}
      <h4>Kết nối dùng chung</h4>
      <p>Quản lý kênh tại Thiết lập CRM. Quyền xem theo vai trò bên Kinh doanh.</p>
      <div className="h-wrap">
        <a
          href={
            (portable ? "business.html#crm-all" : "/crm/all") +
            "?" +
            new URLSearchParams({ tab: "Thiết lập", section: "links" })
          }
        >
          Mở Kết nối ngoài <ArrowRight size={15} />
        </a>
        <button onClick={() => show({ type: "batches" })}>Lịch sử nhập</button>
      </div>
    </>
  );
}
function System({ palette }: { palette: ReactNode }) {
  const { db, go, refresh, pending, show } = useHr();
  return (
    <>
      <div className="hs-values">
        <div>
          <small>Giờ làm việc</small>
          <b>Việt Nam · UTC+7</b>
        </div>
        <div>
          <small>Phiên bản quy định</small>
          <b>v{(db.policyHistory?.length ?? 0) + (db.regulations?.history.length ?? 0) + 1}</b>
        </div>
        <div>
          <small>Kỳ công đã khóa</small>
          <b>{Object.values(db.periods).filter((p) => p.locked).length}</b>
        </div>
        <div>
          <small>Mốc của tôi chờ đồng bộ</small>
          <b>{pending.length}</b>
        </div>
      </div>
      <SystemEditor />
      <TrialBackup />
      <p>Gửi email theo đơn vị · Chưa kết nối. Không lưu mật khẩu trên thiết bị.</p>
      <p>Bản thử lưu trong trình duyệt. Chỉ dùng hồ sơ mẫu. Mốc chờ đồng bộ sẽ chuyển quản lý kiểm tra.</p>
      <div className="h-wrap">
        <button onClick={() => void refresh()}>Làm mới dữ liệu</button>
        <button onClick={() => go("audit")}>Nhật ký ({db.log.length})</button>
        <button onClick={() => go("devices")}>Thiết bị</button>
        <button onClick={() => show({ type: "batches" })}>Lịch sử nhập</button>
      </div>
      {palette}
    </>
  );
}
function Reminders() {
  const { db, me, save, busy, show } = useHr();
  return (
    <>
      <p>
        Thông báo tại chuông của {me.name}. Nhắc duyệt đơn, xác nhận công và mốc cần kiểm tra luôn được giữ.
      </p>
      <SystemEditor alerts />
      {(Object.keys(reminderOptions) as Reminder[]).map((key) => {
        const on = !db.muted?.[me.id]?.includes(key);
        return (
          <div key={key} className="hs-line">
            <div>
              <b>{reminderOptions[key]}</b>
            </div>
            <button
              type="button"
              className="hs-toggle"
              role="switch"
              aria-label={reminderOptions[key]}
              aria-checked={on}
              disabled={busy}
              onClick={() =>
                void save(
                  { action: "reminder", key, enabled: !on },
                  on ? "Đã tắt nhắc cá nhân." : "Đã bật nhắc cá nhân.",
                  true,
                )
              }
            >
              <i />
              {on ? "Bật" : "Tắt"}
            </button>
          </div>
        );
      })}
      <button type="button" onClick={() => show({ type: "alerts" })}>
        <BellRing size={16} /> Xem thông báo
      </button>
    </>
  );
}
function Bin() {
  const { db, me, save, busy, show } = useHr();
  const drafts = db.forms.filter(
    (f) => f.employee === me.id && f.status === "Nháp" && !f.notes.length && !f.steps.length,
  );
  const bin = (db.bin ?? []).filter((x) => x.form.employee === me.id);
  return (
    <>
      <p>Không xóa đơn đã gửi, đơn được yêu cầu bổ sung, mốc công hoặc hồ sơ.</p>
      <ArchivePanel />
      <h4>Nháp cá nhân chờ khôi phục · {bin.length}</h4>
      {!bin.length && <Empty>Thùng rác trống.</Empty>}
      {bin.map(({ form: f, at }) => (
        <div className="hs-line" key={f.id}>
          <div>
            <b>
              {kinds[f.kind]} · {stamp(f.from)}
            </b>
            <p>{f.reason || "Chưa có lý do"}</p>
            <small>Đã chuyển ngày {stamp(vietnam(at))}</small>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void save({ action: "restoreDraft", id: f.id }, "Đã khôi phục vào Đơn từ.", true)}
          >
            Khôi phục
          </button>
        </div>
      ))}
      <h4>Nháp chưa gửi · {drafts.length}</h4>
      {drafts.map((f) => (
        <div key={f.id} className="hs-line">
          <div>
            <b>
              {kinds[f.kind]} · {stamp(f.from)}
            </b>
            <p>{f.reason || "Chưa có lý do"}</p>
          </div>
          <button type="button" onClick={() => show({ type: "form", id: f.id })}>
            Mở
          </button>
          <button
            type="button"
            aria-label={"Chuyển vào thùng rác " + kinds[f.kind]}
            onClick={() => show({ type: "binDraft", id: f.id })}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => show({ type: "groups" })}>
        Tạo đơn
      </button>
    </>
  );
}
export function PersonalSettings() {
  const { db, me, overlay, save, page, show } = useHr();
  if (overlay?.type === "binDraft") {
    const f = db.forms.find((f) => f.id === overlay.id && f.employee === me.id && f.status === "Nháp");
    if (!f) return <Drawer title="Thùng rác">Không còn đơn nháp này.</Drawer>;
    return (
      <Drawer
        title="Chuyển vào thùng rác?"
        submit="Chuyển nháp"
        onSubmit={async () => {
          if (
            (await save({ action: "binDraft", id: f.id }, "Đã chuyển vào thùng rác.")) &&
            page !== "settings"
          )
            show({ type: "bin" });
        }}
      >
        <p>
          {kinds[f.kind]} · {stamp(f.from)}
        </p>
        <p>Bạn có thể khôi phục lại sau.</p>
      </Drawer>
    );
  }
  const trash = overlay?.type === "bin";
  return (
    <Drawer title={trash ? "Thùng rác của tôi" : sections.reminders}>
      <div className="h-stack">{trash ? <Bin /> : <Reminders />}</div>
    </Drawer>
  );
}
