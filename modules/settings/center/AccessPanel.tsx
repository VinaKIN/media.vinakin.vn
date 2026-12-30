import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutGrid,
  ShieldCheck,
  UsersRound,
  History,
  Plus,
  X,
  UserPlus,
  Network,
  Building2,
  UserRound,
  Crown,
  Check,
} from "lucide-react";
import type { Context } from "../Center";
import { accounts } from "../logic/preview-identity";
import {
  actions,
  actionCodes,
  active,
  functions,
  rolesOf,
  bases,
  builtIn,
  ceiling,
  type Item,
  type Base,
  type Registry,
} from "../logic/registry";
import {
  levels,
  root,
  rootRole,
  scopes,
  ranges,
  selectedScope,
  indicators,
  selectedMetrics,
  tierOf,
  roleTemplate,
  baseOptions,
  withOperator,
  assignUsers,
  newAccount,
  accessFor,
  saveRole,
  type Tier,
  type Session,
  type Assignment,
  type Person,
} from "../logic/levels";
import { AppBoard } from "./AppBoard";
import { Activity } from "./Activity";
import { changeTiers } from "../logic/app-rights";
import { Listing } from "./CatalogTable";

const rank = Object.keys(levels) as Tier[];
const icons = {
  operator: ShieldCheck,
  board: Crown,
  department: Building2,
  employee: UserRound,
};
const tiers = (r: Registry, u: Item) =>
  u.kind === "role"
    ? [tierOf(u)]
    : [...new Set(rolesOf(r.rows, u).map(tierOf))];
const linked = (reg: Registry, id: string) =>
  reg.rows.find((x) => x.id === id)?.name ?? id;
const options = (items: Item[]) =>
  items.map((x) => (
    <option value={x.id} key={x.id}>
      {x.name} · {x.id}
    </option>
  ));
const levelOptions = rank.map((t) => (
  <option key={t} value={t}>
    {levels[t]}
  </option>
));
type Staff = Person & { org: string; title: string };
type PanelProps = {
  ctx: Context;
  reg: Registry;
  staff: Staff[] | null;
  tab: string;
  openOld: (item: Item, fresh: boolean) => void;
};
type Draft = {
  mode: "user" | "role" | "bulk" | "check";
  item?: Item;
  version: number;
};
type Save = (update: (s: Session) => Registry, label: string) => void;
export function AccessNav({
  tab,
  entries,
  pending,
}: {
  tab: string;
  entries: Record<string, string>;
  pending: number;
}) {
  const main = [
    ["", "Người dùng", UsersRound],
    ["role", "Cấp và quyền", ShieldCheck],
    ["apps", "Ứng dụng", LayoutGrid],
    ["changes", "Lịch sử", History],
  ] as const;
  const more = Object.entries(entries).filter(
    ([key]) => !main.some(([k]) => k === key),
  );
  return (
    <nav className="lv-nav" aria-label="Người dùng và phân quyền">
      {main.map(([id, name, Icon]) => (
        <a
          key={id}
          href={"#roles" + (id ? "/" + id : "")}
          aria-current={tab === id ? "page" : undefined}
        >
          <Icon size={17} />
          {name}
        </a>
      ))}
      <select
        aria-label="Chức năng khác"
        value={more.some(([k]) => tab === k) ? tab : ""}
        onChange={(e) => {
          if (e.target.value === "system")
            location.href =
              (location.pathname.endsWith("/v5/settings.html") ? "" : "v5/") +
              "permissions.html#3.10";
          else if (e.target.value) location.hash = "roles/" + e.target.value;
        }}
      >
        <option value="">Khác{pending ? " · " + pending + " chờ" : ""}</option>
        {more.map(([k, name]) => (
          <option key={k} value={k}>
            {name}
            {k === "pending" ? " (" + pending + ")" : ""}
          </option>
        ))}
        <option value="system">V5 · Sổ quyền riêng</option>
      </select>
    </nav>
  );
}

export function AccessPanel(props: PanelProps) {
  let reg = props.reg;
  try {
    if (props.ctx.portable) reg = withOperator(reg);
  } catch (e) {
    return (
      <article role="alert">
        {e instanceof Error ? e.message : "Chưa đọc được danh sách."}
      </article>
    );
  }
  return <Panel {...props} reg={reg} />;
}
function Panel({ ctx, reg, tab, staff, openOld }: PanelProps) {
  const [filter, show] = useState<Tier | "">(""),
    [selection, select] = useState<string[]>([]),
    [draft, open] = useState<Draft | null>(null),
    [problem, warn] = useState(""),
    [busy, lock] = useState(false);
  const roles = tab === "role",
    operating = !!ctx.operating && ctx.actor === "admin" && ctx.portable;
  const users = active(reg.rows, "user"),
    items = roles ? active(reg.rows, "role") : users;
  const visible = items.filter(
    (x) => !filter || tiers(reg, x).includes(filter),
  );
  const can = (u: Item) => u.id !== root && !u.roles.includes("VT-ADMIN");
  const begin = (mode: Draft["mode"], item?: Item) => {
    warn("");
    open({ mode, item, version: reg.version });
  };
  const stop = () => {
    open(null);
    lock(false);
    warn("");
  };
  const save: Save = (update, label) => {
    if (!operating || !draft || busy) return;
    try {
      const next = update({
        operatorId: root,
        version: draft.version,
        at: new Date().toISOString(),
      });
      lock(true);
      ctx.change(
        { ...ctx.book, registry: next },
        "Vận hành · " + label,
        undefined,
        () => {
          stop();
          select([]);
          show("");
        },
        (msg) => {
          warn(msg);
          lock(false);
        },
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Chưa thể lưu.");
    }
  };
  if (tab === "apps")
    return (
      <AppBoard
        ctx={ctx}
        reg={reg}
        operating={operating}
        log={(r) => <Log reg={r} />}
      />
    );
  if (tab === "changes")
    return ctx.portable ? (
      <Activity
        ctx={ctx}
        reg={reg}
        operating={operating}
        log={(tier) => <Log reg={reg} tier={tier} />}
      />
    ) : (
      <Log reg={reg} />
    );
  function edit(x: Item) {
    if (
      roles &&
      !operating &&
      ctx.actor === "admin" &&
      !builtIn(x) &&
      !x.data.tier
    )
      openOld(x, false);
    else if (roles) begin("role", x);
    else begin("check", x);
  }
  function add() {
    if (operating) begin(roles ? "role" : "user");
    else if (ctx.actor === "admin")
      openOld(
        {
          kind: roles ? "role" : "user",
          id: "",
          name: "",
          roles: [],
          members: [],
          removed: false,
          grants: [],
          data: roles ? {} : { state: "Chờ kích hoạt" },
        },
        true,
      );
  }
  return (
    <div className="lv-wrap">
      <div className="lv-ranks" aria-label="Lọc theo cấp">
        {rank.map((t) => {
          const Icon = icons[t],
            n = items.filter((x) => tiers(reg, x).includes(t)).length;
          return (
            <button
              type="button"
              key={t}
              aria-pressed={t === filter}
              onClick={() => {
                show(filter === t ? "" : t);
                select([]);
              }}
            >
              <i>
                <Icon size={18} />
              </i>
              <span>{levels[t]}</span>
              <b>{n}</b>
            </button>
          );
        })}
      </div>
      <Listing
        key={filter}
        ctx={ctx}
        title={roles ? "Bộ quyền" : "Người dùng"}
        filters={roles ? [2] : [1, 4]}
        allLabels={{ 1: "Mọi phòng", 2: "Mọi vai trò", 4: "Mọi trạng thái" }}
        hidden={roles ? [] : [5, 6]}
        selection={
          operating && !roles ? { ids: selection, can, set: select } : undefined
        }
        description={
          !operating
            ? "Tài khoản Vận hành có thể thêm người và phân bổ theo bốn cấp."
            : undefined
        }
        cols={
          roles
            ? [
                "Tên bộ quyền",
                "Cấp",
                "Vai trò cơ sở",
                "Chức năng",
                "Người dùng",
                "Loại",
              ]
            : [
                "Họ tên",
                "Phòng ban",
                "Cấp",
                "Vai trò",
                "Trạng thái",
                "Quản lý",
                "Email mẫu",
              ]
        }
        lines={visible.map((item) => ({
          item,
          id: item.id,
          cells: roles
            ? [
                item.name,
                levels[tierOf(item)],
                item.id === rootRole
                  ? "Vận hành"
                  : bases[item.data.base as Base],
                String(item.grants.filter((g) => g.endsWith(".v")).length),
                String(
                  users.filter((u) =>
                    rolesOf(reg.rows, u).some((r) => r.id === item.id),
                  ).length,
                ),
                builtIn(item) || item.id === rootRole ? "Chuẩn" : "Tùy chỉnh",
              ]
            : [
                item.name,
                linked(reg, item.data.unit),
                tiers(reg, item)
                  .map((t) => levels[t])
                  .join(", "),
                rolesOf(reg.rows, item)
                  .map((r) => r.name)
                  .join(", ") || "Chưa gán",
                item.data.state,
                linked(reg, item.data.head) || "—",
                item.data.email,
              ],
        }))}
        edit={edit}
        tools={
          <>
            {operating && !roles && (
              <>
                <button
                  disabled={!selection.length}
                  onClick={() => begin("bulk")}
                >
                  <Network size={16} />
                  Phân bổ{selection.length ? " (" + selection.length + ")" : ""}
                </button>
                {selection.length > 0 && (
                  <button onClick={() => select([])}>Bỏ chọn</button>
                )}
              </>
            )}
            {ctx.actor === "admin" && (
              <button className="sc-primary" onClick={add}>
                {roles ? <Plus size={17} /> : <UserPlus size={17} />}
                {roles ? "Tạo quyền" : "Thêm người"}
              </button>
            )}
          </>
        }
      />
      {draft && (
        <Drawer
          key={draft.mode}
          title={
            draft.mode === "bulk"
              ? "Phân bổ " + selection.length + " người"
              : draft.mode === "check"
                ? "Kiểm tra quyền"
                : draft.mode === "role"
                  ? draft.item?.name || "Tạo quyền"
                  : draft.item
                    ? "Sửa người dùng"
                    : "Thêm người"
          }
          busy={busy}
          close={stop}
          problem={problem}
        >
          {draft.mode === "check" && draft.item && (
            <Effective
              reg={reg}
              user={draft.item}
              edit={
                operating && can(draft.item)
                  ? () => begin("user", draft.item)
                  : !operating &&
                      ctx.actor === "admin" &&
                      draft.item.id !== root
                    ? () => {
                        stop();
                        openOld(draft.item!, false);
                      }
                    : undefined
              }
            />
          )}
          {draft.mode === "role" && (
            <RoleForm
              reg={reg}
              source={draft.item}
              operating={operating}
              save={save}
            />
          )}
          {(draft.mode === "user" || draft.mode === "bulk") && (
            <PeopleForm
              reg={reg}
              staff={staff}
              source={draft.item}
              ids={draft.mode === "bulk" ? selection : []}
              save={save}
            />
          )}
        </Drawer>
      )}
    </div>
  );
}

function Drawer({
  title,
  children,
  close,
  problem,
  busy,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  problem: string;
  busy: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [dirty, mark] = useState(false),
    [ask, confirm] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const exit = () => {
    if (!busy) {
      if (dirty) confirm(true);
      else close();
    }
  };
  return (
    <dialog
      className="lv-drawer"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Đóng bảng" onClick={exit}>
          <X size={19} />
        </button>
      </header>
      <div
        className="lv-scroll"
        onChange={(e) => {
          if ((e.target as HTMLElement).closest("form")) mark(true);
        }}
      >
        <fieldset disabled={busy}>{children}</fieldset>
      </div>
      {problem && (
        <p className="sc-warn" role="alert">
          {problem}
        </p>
      )}
      {ask && (
        <footer>
          <b>Bỏ thay đổi chưa lưu?</b>
          <button onClick={() => confirm(false)}>Tiếp tục sửa</button>
          <button onClick={close}>Bỏ thay đổi</button>
        </footer>
      )}
    </dialog>
  );
}

function PeopleForm({
  reg,
  staff,
  source,
  ids,
  save,
}: {
  reg: Registry;
  staff: Staff[] | null;
  source?: Item;
  ids: string[];
  save: Save;
}) {
  const users = active(reg.rows, "user"),
    units = active(reg.rows, "unit").filter(
      (u) => u.data.usage !== "Ngừng dùng",
    );
  const all = active(reg.rows, "role").filter(
    (r) => r.data.base !== "admin" || r.id === rootRole,
  );
  const start = all.find((r) => source?.roles.includes(r.id));
  const [person, link] = useState(source?.data.person ?? ""),
    [tier, level] = useState<Tier>(start ? tierOf(start) : "employee"),
    [unit, place] = useState(source?.data.unit ?? ""),
    [head, lead] = useState(source?.data.head ?? ""),
    [role, pick] = useState(start?.id ?? "");
  const people = (staff ?? []).filter(
    (p) =>
      !users.some((u) => u.id !== source?.id && u.data.person === p.id) &&
      !reg.pending.some((r) => r.candidate.data.person === p.id),
  );
  const chosen = people.find((p) => p.id === person);
  const assigned = all.find((r) => r.id === role);
  const profile =
    assigned && assigned.data.base !== "admin"
      ? accounts[assigned.data.base as Base]?.[0]
      : undefined;
  const selected = users.filter((x) => ids.includes(x.id));
  return (
    <form
      className="lv-form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const field = (key: string) => String(data.get(key) ?? "").trim();
        const assign: Assignment = { tier, role, head, unit };
        if (ids.length)
          save(
            (s) => assignUsers(reg, s, ids, assign),
            "Đã phân bổ " + ids.length + " người · " + unit,
          );
        else {
          const id = source?.id || field("code").toUpperCase();
          save(
            (s) =>
              newAccount(
                reg,
                s,
                {
                  ...assign,
                  id,
                  person,
                  name: chosen?.name || field("name"),
                  email: field("email"),
                  profile: field("profile"),
                  state: field("state"),
                },
                staff ?? [],
                !!source,
              ),
            (source ? "Đã cập nhật " : "Đã thêm ") + id,
          );
        }
      }}
    >
      {ids.length ? (
        <section className="lv-summary">
          <b>{ids.length} người được chọn</b>
          <p>{selected.map((u) => u.name + " (" + u.id + ")").join(", ")}</p>
          <small>
            Thay phòng chính, quản lý và vai trò trực tiếp cho toàn bộ danh
            sách. Giữ các nhóm đã tham gia.
          </small>
        </section>
      ) : (
        <>
          <label>
            Hồ sơ nhân sự
            <select value={person} onChange={(e) => link(e.target.value)}>
              <option value="">Thêm người mẫu</option>
              {person && !chosen && (
                <option value={person}>{person} · Đã ghép</option>
              )}
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.id} · {p.org}
                </option>
              ))}
            </select>
          </label>
          {!staff && (
            <small role="alert">
              Không đọc được hồ sơ gốc. Chỉ thêm người mẫu.
            </small>
          )}
          <div className="lv-two">
            <label>
              Mã tài khoản
              <input
                required
                name="code"
                maxLength={31}
                placeholder="TK-001"
                readOnly={!!source}
                defaultValue={source?.id}
              />
            </label>
            <label>
              Họ và tên
              <input
                required
                key={person}
                name="name"
                maxLength={130}
                readOnly={!!chosen}
                defaultValue={chosen?.name || source?.name}
              />
            </label>
            <label>
              Email mẫu
              <input
                required
                type="email"
                name="email"
                maxLength={128}
                placeholder="ten@example.test"
                defaultValue={source?.data.email}
              />
            </label>
            <label>
              Trạng thái
              <select
                name="state"
                defaultValue={source?.data.state ?? "Hoạt động"}
              >
                {["Hoạt động", "Chờ kích hoạt", "Tạm ngưng"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <small>
            Chỉ dùng @example.test. Không gửi thư, tạo đăng nhập thật hay sửa hồ
            sơ nhân sự gốc.
          </small>
        </>
      )}
      <h3>Phân công</h3>
      <div className="lv-two">
        <label>
          Phòng ban chính
          <select
            required
            value={unit}
            onChange={(e) => {
              place(e.target.value);
              const manager = units.find((u) => u.id === e.target.value)?.data
                .head;
              lead(
                manager && manager !== source?.id && !ids.includes(manager)
                  ? manager
                  : "",
              );
            }}
          >
            <option value="">Chọn phòng ban</option>
            {options(units)}
          </select>
        </label>
        <label>
          Quản lý trực tiếp
          <select value={head} onChange={(e) => lead(e.target.value)}>
            <option value="">Chưa phân công</option>
            {options(
              users.filter(
                (u) =>
                  u.data.state === "Hoạt động" &&
                  u.id !== source?.id &&
                  !ids.includes(u.id) &&
                  !u.roles.includes("VT-ADMIN"),
              ),
            )}
          </select>
        </label>
        <label>
          Cấp quyền
          <select
            value={tier}
            onChange={(e) => {
              level(e.target.value as Tier);
              pick("");
            }}
          >
            {levelOptions}
          </select>
        </label>
        <label>
          Vai trò
          <select required value={role} onChange={(e) => pick(e.target.value)}>
            <option value="">Chọn vai trò</option>
            {options(all.filter((r) => tierOf(r) === tier))}
          </select>
        </label>
      </div>
      {!ids.length && profile && (
        <label>
          Ghép phiên mẫu để ghi lịch sử sử dụng
          <select
            key={profile}
            name="profile"
            defaultValue={source?.data.profile === profile ? profile : ""}
          >
            <option value="">Chưa ghép phiên</option>
            <option
              value={profile}
              disabled={users.some(
                (u) => u.id !== source?.id && u.data.profile === profile,
              )}
            >
              {bases[assigned!.data.base as Base]} · {profile}
              {users.some(
                (u) => u.id !== source?.id && u.data.profile === profile,
              )
                ? " · Đã ghép"
                : ""}
            </option>
          </select>
          <small>
            Chỉ ghép khi đã đối chiếu đúng người. Mỗi mã phiên chỉ ghép một tài
            khoản. Đổi vai trò cơ sở sẽ bỏ liên kết.
          </small>
        </label>
      )}
      {assigned && (
        <div className="lv-summary">
          <b>{assigned.name}</b>
          <p>
            {assigned.grants.filter((g) => g.endsWith(".v")).length} chức năng ·{" "}
            {Array.from(
              new Set(
                functions
                  .filter((f) => assigned.grants.includes(f.id + ".v"))
                  .map((f) => scopes[selectedScope(assigned, f.id)!]),
              ),
            ).join(", ")}
          </p>
          {tier === "operator" && (
            <strong>Toàn quyền xem và phân quyền trong bản thử.</strong>
          )}
        </div>
      )}
      {source && source.roles.length > 1 && (
        <p className="sc-warn">
          Khi lưu, các vai trò trực tiếp cũ được thay bằng vai trò đã chọn.
        </p>
      )}
      <footer>
        <small>Áp dụng ngay trong bản thử và ghi lịch sử.</small>
        <button className="sc-primary">
          <Check size={17} />
          {ids.length
            ? "Xác nhận phân bổ"
            : source
              ? "Lưu thay đổi"
              : "Lưu người dùng"}
        </button>
      </footer>
    </form>
  );
}

const actLabels = (keys: string[]) =>
  actions
    .filter((_, i) => keys.some((k) => k.endsWith("." + actionCodes[i])))
    .join(" · ");
const metricLabels = (key: string, ids: string[]) =>
  indicators(key)
    .filter((m) => ids.includes(m.id))
    .map((m) => m.name)
    .join(", ") || "Không hiển thị chỉ số";
function RoleForm({
  reg,
  source,
  operating,
  save,
}: {
  reg: Registry;
  source?: Item;
  operating: boolean;
  save: Save;
}) {
  const [role, set] = useState<Item>(() =>
    source
      ? { ...source, data: { ...source.data, tier: tierOf(source) } }
      : roleTemplate("sale", "employee"),
  );
  const [app, show] = useState(""),
    [copy, clone] = useState(false);
  const base = role.data.base as Base,
    tier = tierOf(role);
  const editing = !!source && !copy,
    locked = !operating || builtIn(role) || base === "admin";
  const allowed = role.id === rootRole ? role.grants : ceiling(base);
  const available = functions.filter((f) => allowed.includes(f.id + ".v"));
  const apps: string[] = Array.from(new Set(available.map((f) => f.app)));
  const current = apps.includes(app) ? app : apps[0];
  const count = active(reg.rows, "user").filter((u) =>
    rolesOf(reg.rows, u).some((r) => r.id === role.id),
  ).length;
  function restart(t: Tier, b: Base) {
    show("");
    set({ ...roleTemplate(b, t), name: role.name, id: role.id });
  }
  function toggle(key: string, code: string, yes: boolean) {
    const next = new Set(role.grants);
    if (yes) {
      next.add(key + ".v");
      next.add(key + "." + code);
    } else if (code === "v") {
      for (const id of next) if (id.startsWith(key + ".")) next.delete(id);
    } else next.delete(key + "." + code);
    set({ ...role, grants: [...next] });
  }
  const change = (key: string, value: string) =>
    set({ ...role, data: { ...role.data, [key]: value } });
  return (
    <form
      className="lv-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!locked)
          save(
            (s) =>
              saveRole(
                reg,
                s,
                { ...role, id: role.id.trim(), name: role.name.trim() },
                editing,
              ),
            "Đã lưu bộ quyền " + role.id,
          );
      }}
    >
      <div className="lv-two">
        <label>
          Mã bộ quyền
          <input
            required
            maxLength={31}
            readOnly={editing}
            placeholder="VT-CSKH"
            value={role.id}
            onChange={(e) => set({ ...role, id: e.target.value.toUpperCase() })}
          />
        </label>
        <label>
          Tên bộ quyền
          <input
            required
            maxLength={130}
            readOnly={locked}
            value={role.name}
            onChange={(e) => set({ ...role, name: e.target.value })}
          />
        </label>
        <label>
          Cấp quyền
          <select
            disabled={editing}
            value={tier}
            onChange={(e) => {
              const t = e.target.value as Tier;
              restart(t, baseOptions(t)[0]);
            }}
          >
            {rank
              .filter((t) => t !== "operator" || tier === t)
              .map((t) => (
                <option key={t} value={t}>
                  {levels[t]}
                </option>
              ))}
          </select>
        </label>
        <label>
          Vai trò cơ sở
          <select
            disabled={editing}
            value={base}
            onChange={(e) => restart(tier, e.target.value as Base)}
          >
            {(editing ? [base] : baseOptions(tier)).map((b) => (
              <option key={b} value={b}>
                {tier === "operator" ? "Vận hành" : bases[b]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!editing && (
        <small>
          Đổi cấp hoặc vai trò cơ sở sẽ đặt lại các lựa chọn. Chỉ hiện các chức
          năng có thể cấp.
        </small>
      )}
      <label>
        Ứng dụng
        <select value={current} onChange={(e) => show(e.target.value)}>
          {apps.map((a) => (
            <option key={a} value={a}>
              {a} ·{" "}
              {
                available.filter(
                  (f) => f.app === a && role.grants.includes(f.id + ".v"),
                ).length
              }
              /{available.filter((f) => f.app === a).length} chức năng
            </option>
          ))}
        </select>
      </label>
      {available
        .filter((f) => f.app === current)
        .map(({ id, label }) => {
          const on = role.grants.includes(id + ".v"),
            selected = selectedMetrics(role, id);
          return (
            <fieldset
              className="lv-feature"
              disabled={locked}
              key={id}
              aria-label={label}
            >
              <strong>{label}</strong>
              <div className="lv-actions">
                {actions.map((a, i) => {
                  const code = actionCodes[i],
                    grant = id + "." + code;
                  return (
                    allowed.includes(grant) && (
                      <label key={a}>
                        <input
                          type="checkbox"
                          checked={role.grants.includes(grant)}
                          onChange={(e) => toggle(id, code, e.target.checked)}
                        />
                        {a}
                      </label>
                    )
                  );
                })}
              </div>
              {on && (
                <>
                  <label>
                    Phạm vi xem
                    <select
                      value={selectedScope(role, id) ?? ""}
                      onChange={(e) => change("scope." + id, e.target.value)}
                    >
                      {ranges(base, tier).map((s) => (
                        <option key={s} value={s}>
                          {scopes[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>Chỉ số được xem</small>
                  <div className="lv-actions">
                    {indicators(id).map((m) => (
                      <label key={m.id}>
                        <input
                          type="checkbox"
                          checked={selected.includes(m.id)}
                          onChange={(e) =>
                            change(
                              "metrics." + id,
                              (e.target.checked
                                ? [...selected, m.id]
                                : selected.filter((x) => x !== m.id)
                              ).join(","),
                            )
                          }
                        />
                        {m.name}
                      </label>
                    ))}
                  </div>
                </>
              )}
            </fieldset>
          );
        })}
      <footer>
        <small>
          {role.grants.filter((g) => g.endsWith(".v")).length} chức năng đã chọn
          {editing ? " · " + count + " người đang dùng" : ""}
        </small>
        {locked && operating && base !== "admin" && (
          <button
            type="button"
            onClick={() => {
              clone(true);
              set({ ...role, id: "", name: role.name + " tùy chỉnh" });
            }}
          >
            Tạo từ mẫu
          </button>
        )}
        {!locked && (
          <button className="sc-primary" disabled={!role.grants.length}>
            <Check size={16} />
            Lưu bộ quyền
          </button>
        )}
      </footer>
    </form>
  );
}

function Effective({
  reg,
  user,
  edit,
}: {
  reg: Registry;
  user: Item;
  edit?: () => void;
}) {
  const roles = rolesOf(reg.rows, user);
  const [role, choose] = useState(user.roles[0] ?? roles[0]?.id ?? "");
  const list = functions
    .map((f) => ({ ...f, ...accessFor(reg, user.id, role, f.id) }))
    .filter((x) => x.allowed);
  return (
    <div className="lv-form">
      <section className="lv-summary">
        <b>
          {user.name} · {user.id}
        </b>
        <p>
          {linked(reg, user.data.unit)} · {user.data.state}
        </p>
        <small>
          Phiên mẫu ·{" "}
          {user.id === root ? "Vận hành" : user.data.profile || "Chưa ghép"}
          <br />
          Quản lý trực tiếp · {linked(reg, user.data.head) || "Chưa phân công"}
        </small>
      </section>
      {edit && (
        <button className="sc-primary" onClick={edit}>
          Sửa và phân bổ
        </button>
      )}
      {roles.length > 0 && (
        <label>
          Vai trò đang kiểm tra
          <select value={role} onChange={(e) => choose(e.target.value)}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {levels[tierOf(r)]} · {r.name} ·{" "}
                {user.roles.includes(r.id) ? "Trực tiếp" : "Qua nhóm"}
              </option>
            ))}
          </select>
        </label>
      )}
      {roles.length > 1 && (
        <small>
          Kiểm tra từng vai trò riêng. Quyền của các vai trò không cộng dồn.
        </small>
      )}
      {!list.length && <p>Chưa có quyền hiệu lực ở vai trò này.</p>}
      {list.map((f) => (
        <section className="lv-feature" key={f.id}>
          <strong>
            {f.app} / {f.label}
          </strong>
          <b>{scopes[f.scope!]}</b>
          <div>{actLabels(f.actions)}</div>
          <small>{metricLabels(f.id, f.metrics)}</small>
        </section>
      ))}
    </div>
  );
}

function Changes({ reg, item }: { reg: Registry; item: Item }) {
  return (
    <div className="lv-summary">
      <b>
        {item.name} · {item.id}
      </b>
      {item.kind === "user" && (
        <p>
          {linked(reg, item.data.unit)} · {item.data.state} · Quản lý{" "}
          {linked(reg, item.data.head) || "chưa gán"} ·{" "}
          {item.data.person || "Người mẫu"} · {item.data.email} · Phiên{" "}
          {item.data.profile || "chưa ghép"}
        </p>
      )}
      {item.kind === "role" && (
        <>
          <p>
            {levels[tierOf(item)]} · {bases[item.data.base as Base]}
          </p>
          {functions
            .filter((f) => item.grants.includes(f.id + ".v"))
            .map((f) => (
              <p key={f.id}>
                {f.label} · {scopes[selectedScope(item, f.id)!]} ·{" "}
                {actLabels(item.grants.filter((k) => k.startsWith(f.id + ".")))}{" "}
                · {metricLabels(f.id, selectedMetrics(item, f.id))}
              </p>
            ))}
        </>
      )}
      {item.roles.map((id) => (
        <p key={id}>
          {linked(reg, id)} · {id}
        </p>
      ))}
      {item.kind === "group" && (
        <p>{item.members.map((id) => linked(reg, id)).join(", ")}</p>
      )}
      {item.removed && <p>Đã gỡ</p>}
    </div>
  );
}
function Log({ reg, tier }: { reg: Registry; tier?: Tier | "" }) {
  const [q, type] = useState("");
  const rows = changeTiers(reg).filter(
    ({ event: h, tiers }) =>
      (!tier || tiers.includes(tier)) &&
      ["user", "role", "group"].includes(h.after.kind) &&
      [h.after.name, h.after.id, h.operatorId, h.before?.name]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(q.trim().toLocaleLowerCase("vi")),
  );
  return (
    <article className="lv-log">
      <h2>Lịch sử phân quyền · {rows.length}</h2>
      <input
        type="search"
        aria-label="Tìm thay đổi"
        value={q}
        onChange={(e) => type(e.target.value)}
        placeholder="Tên hoặc mã người dùng, bộ quyền…"
      />
      {!rows.length && <p>Không có thay đổi phù hợp.</p>}
      {rows.map(({ event: h, tiers }) => (
        <details key={h.version}>
          <summary>
            {h.after.removed ? "Gỡ" : h.before ? "Sửa" : "Thêm"} ·{" "}
            {h.after.name} ({h.after.id}){" "}
            <small>
              {tiers.map((t) => levels[t]).join(" / ")} ·{" "}
              {h.operatorId || bases[h.by as Base]} ·{" "}
              {new Date(h.at).toLocaleString("vi-VN")}
            </small>
          </summary>
          <div className="lv-two">
            <div>
              <h3>Trước</h3>
              {h.before ? (
                <Changes reg={reg} item={h.before} />
              ) : (
                <p>Chưa có</p>
              )}
            </div>
            <div>
              <h3>Sau</h3>
              <Changes reg={reg} item={h.after} />
            </div>
          </div>
        </details>
      ))}
    </article>
  );
}
