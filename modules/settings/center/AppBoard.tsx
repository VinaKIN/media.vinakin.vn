import { useRef, useState } from "react";
import {
  BriefcaseBusiness,
  Megaphone,
  Wallet,
  Boxes,
  ContactRound,
  CalendarCheck,
  Banknote,
  Workflow,
  Settings2,
  ShieldCheck,
  Crown,
  Building2,
  UserRound,
  Plus,
  Minus,
  Copy,
  GripVertical,
  Eye,
  LockKeyhole,
  Check,
  UsersRound,
} from "lucide-react";
import type { Context } from "../Center";
import {
  active,
  initialRegistry,
  actions,
  actionCodes,
  bases,
  rolesOf,
  type Base,
  type Registry,
  type Item,
} from "../logic/registry";
import {
  levels,
  indicators,
  scopes,
  tierOf,
  root,
  withOperator,
  saveRole,
  roleTemplate,
  type Tier,
} from "../logic/levels";
import {
  appList,
  appMatrix,
  editable,
  draftApps,
  roleAudience,
  saveApps,
  type Moves,
  type AppId,
} from "../logic/app-rights";
import { currentViewer } from "../usage-preview";

const icons = {
  sales: BriefcaseBusiness,
  marketing: Megaphone,
  debt: Wallet,
  stock: Boxes,
  people: ContactRound,
  hr: CalendarCheck,
  payroll: Banknote,
  workflow: Workflow,
  settings: Settings2,
};
const tiers = {
  operator: ShieldCheck,
  board: Crown,
  department: Building2,
  employee: UserRound,
};
type App = ReturnType<typeof appMatrix>[number];
function Features({ app }: { app: App }) {
  return (
    <details>
      <summary>
        {app.enabled
          ? app.features.length + " chức năng"
          : "Có thể cấp " + app.allowed.length + " chức năng"}
      </summary>
      {app.enabled ? (
        app.features.map((f) => (
          <div className="ab-feature" key={f.id}>
            <b>{f.label}</b>
            <span>{scopes[f.scope]}</span>
            <small>
              {f.actions
                .map((a) => actions[actionCodes.indexOf(a)])
                .join(" · ")}
            </small>
            <small>
              {indicators(f.id)
                .filter((m) => f.metrics.includes(m.id))
                .map((m) => m.name)
                .join(", ") || "Chưa chọn chỉ số"}
            </small>
          </div>
        ))
      ) : (
        <small>{app.allowed.map((f) => f.label).join(" · ")}</small>
      )}
    </details>
  );
}
type Props = { ctx: Context; reg: Registry; operating: boolean };
// Practice never writes to the shared preview registry or changes the session.
function practiceRegistry() {
  const registry = withOperator(initialRegistry());
  const role = roleTemplate("sale", "employee");
  role.id = "VT-CS";
  role.name = "Chăm sóc khách";
  role.grants = ["contacts.v", "contacts.a", "work.v"];
  registry.rows.push(role);
  const person = registry.rows.find((r) => r.id === "TK-KD")!;
  person.roles = [role.id];
  person.data.tier = "employee";
  return registry;
}
export function AppBoard(
  props: Props & { log: (reg: Registry) => React.ReactNode },
) {
  const [trial, set] = useState<Registry | null>(null);
  const practice = props.ctx.actor === "director" && props.ctx.portable;
  if (!practice) return <ApplicationList {...props} />;
  return (
    <div className="lv-wrap">
      <div className="ab-row ab-note">
        <span>
          {trial
            ? "Đang thử trên dữ liệu riêng. Thoát hoặc tải lại để bỏ toàn bộ thay đổi."
            : "Chế độ xem theo cấp. Thử kéo thả với dữ liệu riêng, giữ nguyên phân công hiện tại."}
        </span>
        <button onClick={() => set(trial ? null : practiceRegistry())}>
          {trial ? "Thoát bản thử" : "Thử kéo thả"}
        </button>
      </div>
      {trial ? (
        <>
          <ApplicationList
            key="practice"
            {...props}
            reg={trial}
            practice={set}
          />
          {!!trial.history?.length && props.log(trial)}
        </>
      ) : (
        <ApplicationList {...props} />
      )}
    </div>
  );
}
type Practice = { practice?: (next: Registry) => void };
function ApplicationList({ ctx, reg, operating, practice }: Props & Practice) {
  const [tier, setTier] = useState<Tier>("employee"),
    [id, select] = useState("");
  const all = active(reg.rows, "role");
  const full = ctx.actor === "admin" || ctx.actor === "director";
  const viewer = currentViewer(reg, ctx.actor);
  const user =
    viewer && active(reg.rows, "user").find((u) => u.id === viewer.id);
  const list = full
    ? all.filter((r) => tierOf(r) === tier)
    : user
      ? rolesOf(reg.rows, user).filter((r) => user.roles.includes(r.id))
      : [];
  const role =
    list.find((r) => r.id === id) ??
    list.find(editable) ??
    list.find((r) => r.data.base !== "admin") ??
    list[0];
  const [dirty, lock] = useState(false);
  return (
    <div className="lv-wrap">
      {full && (
        <div className="lv-ranks" aria-label="Cấp phân quyền">
          {(Object.keys(tiers) as Tier[]).map((t) => {
            const Icon = tiers[t];
            return (
              <button
                type="button"
                key={t}
                disabled={dirty}
                aria-pressed={t === tier}
                onClick={() => {
                  setTier(t);
                  select("");
                }}
              >
                <i>
                  <Icon size={18} />
                </i>
                <span>{levels[t]}</span>
                <b>{all.filter((x) => tierOf(x) === t).length}</b>
              </button>
            );
          })}
        </div>
      )}
      {role ? (
        <article className="ab-pane">
          <header className="ab-row">
            <div>
              <h2>Quyền xem ứng dụng</h2>
              <small>
                {levels[tierOf(role)]} ·{" "}
                {tierOf(role) === "operator"
                  ? "Toàn hệ thống"
                  : bases[role.data.base as Base]}{" "}
                · {role.id}
              </small>
            </div>
            <label>
              Bộ quyền
              <select
                disabled={dirty || !full}
                value={role.id}
                onChange={(e) => select(e.target.value)}
              >
                {list.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.id}
                  </option>
                ))}
              </select>
            </label>
          </header>
          <Board
            key={role.id}
            {...{ ctx, reg, operating, role, select, lock, practice }}
          />
        </article>
      ) : (
        <article>
          {full
            ? "Chưa có bộ quyền ở cấp này."
            : "Chưa ghép phiên mẫu với tài khoản đang hoạt động. Vận hành có thể ghép tại Người dùng → Sửa và phân bổ."}
        </article>
      )}
    </div>
  );
}
function Board({
  reg,
  ctx,
  operating,
  role,
  select,
  lock,
  practice,
}: Props &
  Practice & {
    role: Item;
    select: (id: string) => void;
    lock: (s: boolean) => void;
  }) {
  const [moves, setMoves] = useState<Moves>({}),
    [version, start] = useState(reg.version),
    [copy, showCopy] = useState(false);
  const [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [hover, mark] = useState<boolean | null>(null);
  const drag = useRef<AppId | null>(null);
  const can = (!!practice || operating) && editable(role),
    before = appMatrix(role);
  const changed = before.filter((a) => moves[a.id] !== undefined);
  const outdated = !!(copy || changed.length) && version !== reg.version;
  const apps =
    changed.length && !outdated && can
      ? appMatrix(draftApps(role, moves))
      : before;
  const assigned = roleAudience(reg, role.id);
  const count = assigned.filter((u) => u.data.state === "Hoạt động").length;
  function reset() {
    showCopy(false);
    warn("");
    setMoves({});
    lock(false);
    wait(false);
  }
  function move(id: AppId, enable: boolean) {
    if (!can || busy || outdated) return;
    const old = before.find((a) => a.id === id);
    if (!old?.allowed.length) return;
    const updated = { ...moves };
    if (old.enabled === enable) delete updated[id];
    else updated[id] = enable;
    if (!changed.length) start(reg.version);
    lock(!!Object.keys(updated).length);
    setMoves(updated);
    warn("");
  }
  function save(data?: FormData) {
    if ((!operating && !practice) || busy || outdated) return;
    const session = { operatorId: root, at: new Date().toISOString(), version };
    try {
      let next: Registry,
        target = role.id;
      if (data && copy && role.data.base !== "admin") {
        target = String(data.get("code")).trim().toUpperCase();
        const template = roleTemplate(role.data.base as Base, tierOf(role));
        next = saveRole(
          reg,
          session,
          {
            ...template,
            id: target,
            name: String(data.get("name")).trim(),
            grants: role.grants,
          },
          false,
        );
      } else next = saveApps(reg, session, role.id, moves);
      if (practice) {
        practice(next);
        reset();
        select(target);
        return;
      }
      wait(true);
      ctx.change(
        { ...ctx.book, registry: next },
        "Vận hành · " +
          (data ? "Đã tạo " : "Đã lưu quyền ứng dụng · ") +
          target,
        undefined,
        () => {
          reset();
          select(target);
        },
        (msg) => {
          warn(msg);
          wait(false);
        },
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Chưa lưu được quyền.");
    }
  }
  const unavailable = apps.filter((a) => !a.allowed.length);
  return (
    <>
      <div className="ab-row ab-note">
        <span>
          {can
            ? "Kéo thẻ giữa hai cột hoặc dùng nút − và +. Mở từng thẻ để xem chi tiết."
            : !operating && !practice
              ? "Chỉ tài khoản Vận hành được sửa bộ quyền."
              : role.data.base === "admin"
                ? "Bộ quyền hệ thống được bảo vệ."
                : "Bộ quyền chuẩn được giữ nguyên. Tạo bản riêng để chỉnh và gán cho người dùng."}
        </span>
        {(operating || practice) &&
          !can &&
          !copy &&
          role.data.base !== "admin" && (
            <button
              onClick={() => {
                start(reg.version);
                lock(true);
                showCopy(true);
              }}
            >
              <Copy size={16} />
              Tạo bản riêng
            </button>
          )}
      </div>
      {copy && (
        <form
          className="ab-row ab-review"
          onSubmit={(e) => {
            e.preventDefault();
            save(new FormData(e.currentTarget));
          }}
        >
          <label>
            Mã bộ quyền
            <input name="code" placeholder="VT-CS" maxLength={31} required />
          </label>
          <label>
            Tên bộ quyền
            <input
              name="name"
              defaultValue={role.name + " tùy chỉnh"}
              required
              maxLength={130}
            />
          </label>
          <button type="button" disabled={busy} onClick={reset}>
            Hủy
          </button>
          <button className="sc-primary" disabled={busy || outdated}>
            Lưu bản riêng
          </button>
        </form>
      )}
      {(error || outdated) && (
        <p role="alert">
          {outdated ? "Dữ liệu đã đổi. Hủy nháp và kiểm tra lại." : error}
        </p>
      )}
      {changed.length > 0 && (
        <div className="ab-review">
          <div className="ab-row">
            <div aria-live="polite">
              <strong>
                Chưa lưu · {count} người đang hoạt động bị ảnh hưởng
              </strong>
              <small>
                {assigned.length} tài khoản được gán trực tiếp hoặc qua nhóm ·
                Tính một lần mỗi người
              </small>
            </div>
            <div className="ab-tools">
              <button disabled={busy} onClick={reset}>
                Hủy
              </button>
              <button
                className="sc-primary"
                disabled={busy || outdated || !can}
                onClick={() => save()}
              >
                <Check size={16} />
                Lưu thay đổi
              </button>
            </div>
          </div>
          {changed.map((a) => (
            <div key={a.id} className="ab-diff">
              <b>
                {moves[a.id] ? "Cấp xem" : "Gỡ quyền"} · {a.title}
              </b>
              <span>
                {a.enabled
                  ? a.features
                      .map(
                        (f) =>
                          f.label +
                          " (" +
                          f.actions
                            .map((c) => actions[actionCodes.indexOf(c)])
                            .join(", ") +
                          ")",
                      )
                      .join(" · ") + " → Không truy cập"
                  : "Chưa cấp → " +
                    a.allowed.map((f) => f.label).join(", ") +
                    " · Chỉ xem hồ sơ được giao và số lượng"}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="ab-grid">
        {[true, false].map((on) => {
          const cards = apps.filter(
            (a) => a.enabled === on && a.allowed.length,
          );
          const Icon = on ? Eye : LockKeyhole;
          return (
            <section
              key={String(on)}
              data-lane={on ? "on" : "off"}
              className={"ab-lane" + (hover === on ? " ab-hover" : "")}
              onDragOver={(e) => {
                if (!drag.current) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                mark(on);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                  mark(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = drag.current;
                drag.current = null;
                mark(null);
                if (id && e.dataTransfer.getData("text/plain") === id)
                  move(id, on);
              }}
            >
              <h3>
                <Icon size={17} />
                {on ? "Được xem" : "Chưa cấp"} <span>{cards.length}</span>
              </h3>
              {cards.map((a) => {
                const Symbol = icons[a.id],
                  enabled = can && !busy && !outdated;
                return (
                  <div
                    className="ab-card"
                    key={a.id}
                    data-app={a.id}
                    draggable={enabled}
                    onDragStart={(e) => {
                      if (!enabled) {
                        e.preventDefault();
                        return;
                      }
                      drag.current = a.id;
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", a.id);
                    }}
                    onDragEnd={() => {
                      drag.current = null;
                      mark(null);
                    }}
                  >
                    {enabled && <GripVertical size={16} />}
                    <i>
                      <Symbol size={20} />
                    </i>
                    <div>
                      <strong>{a.title}</strong>
                      <Features app={a} />
                    </div>
                    {can && (
                      <button
                        aria-label={
                          (on ? "Gỡ quyền xem " : "Cấp quyền xem ") + a.title
                        }
                        disabled={!enabled}
                        onClick={() => move(a.id, !on)}
                      >
                        {on ? <Minus size={18} /> : <Plus size={18} />}
                      </button>
                    )}
                  </div>
                );
              })}
              {!cards.length && (
                <div className="ab-empty">
                  {can
                    ? "Thả ứng dụng vào đây"
                    : on
                      ? "Chưa có quyền xem"
                      : "Đã cấp hết ứng dụng phù hợp"}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {operating && (
        <div className="ab-row">
          <a href="#roles">
            <UsersRound size={16} /> Phân bổ người dùng
          </a>
          <a href="#roles/role">Chỉnh chức năng và chỉ số →</a>
        </div>
      )}
      <div className="ab-foot">
        {!!unavailable.length && (
          <small>
            Ngoài phạm vi của vai trò ·{" "}
            {unavailable.map((a) => appList[a.id][0]).join(", ")}
          </small>
        )}
        <small>
          Chat, Mail, Goal và Bàn làm việc chưa có bộ quyền riêng tại đây.{" "}
          {practice
            ? "Thao tác riêng chỉ giữ tới khi thoát."
            : "Bản thử chỉ lưu trên trình duyệt này."}
        </small>
      </div>
    </>
  );
}
