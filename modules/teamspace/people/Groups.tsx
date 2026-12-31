import { DispatchLink } from "./Lifecycle";
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  MapPin,
  HardHat,
  Users,
  Network,
  Plus,
  ChevronRight,
  Pencil,
  Search,
} from "lucide-react";
import { Drawer, download } from "../Forms";
import { scoped, type Row } from "../logic/directory";
import { circleList, groupScope } from "../logic/groups";
import { teamKinds, type Circle } from "../logic/people-data";
import { fold } from "../logic/model";
import { initials, useDesk, Status } from "./Desk";
import { usePinned, PersonImage } from "../../../shared/ui/PersonImage";
import { photoOf } from "../logic/personal";

type Label = Pick<Row, "name" | "id" | "title">;
const nameOf = (people: Label[], id: string) =>
  people.find((p) => p.id === id)?.name ||
  (id ? "Cần kiểm tra" : "Chưa chỉ định");
const matches = (query: string, ...fields: string[]) =>
  fold(fields.join(" ")).includes(fold(query.trim()));
function PeoplePicker({
  people,
  selected,
  onChange,
  keep = "",
}: {
  people: Label[];
  selected: string[];
  onChange: (ids: string[]) => void;
  keep?: string;
}) {
  const [q, find] = useState("");
  const list = people.filter((p) => matches(q, p.id, p.name, p.title));
  return (
    <section className="nm-picker">
      <label>
        Đã chọn {selected.length} · Tìm thành viên
        <input
          type="search"
          placeholder="Mã, họ tên hoặc chức danh"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
      </label>
      <div>
        {list.map((p) => (
          <label className="ts-check" key={p.id}>
            <input
              type="checkbox"
              checked={selected.includes(p.id)}
              disabled={keep === p.id}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...selected, p.id]
                    : selected.filter((id) => id !== p.id),
                )
              }
            />
            <span>
              {p.name}
              <small>
                {p.id} · {p.title}
              </small>
            </span>
          </label>
        ))}
        {!list.length && <p>Không có thành viên phù hợp.</p>}
      </div>
    </section>
  );
}
export function Groups() {
  const { book, d, today, params, role, editor, go, save, link } = useDesk();
  const pin = usePinned();
  const [q, find] = useState(""),
    [kind, type] = useState(""),
    [current, select] = useState<string>("");
  const people = scoped(book, "hr", today).filter(
    (p) => p.active && !d.rosterBin?.some((x) => x.id === p.id),
  );
  const scope = groupScope(d, role, people);
  const me = editor
    ? people.find(
        (p) => p.id === (params.get("seat") || pin || params.get("person")),
      )?.id || people[0]?.id
    : role;
  const mine = !scope.admin || params.has("mine");
  const groups = scope.groups.filter(
    (c) =>
      (!mine || c.members.includes(me)) &&
      (!kind || c.kind === kind) &&
      matches(q, c.name, c.id, c.description, nameOf(people, c.lead)),
  );
  const covered = people.filter((p) =>
    groups.some((g) => g.members.includes(p.id)),
  );
  const selected = scope.groups.find((c) => c.id === current);
  const noLead = groups.filter(
    (g) => !people.some((p) => p.id === g.lead),
  ).length;
  const subset = (c: Circle) => people.filter((p) => c.members.includes(p.id));
  const empty: Circle = {
    id: "",
    name: "",
    description: "",
    kind: teamKinds[0],
    lead: scope.admin ? "" : role,
    delegated: false,
    members: scope.admin ? [] : [role],
  };
  const move = (code: string, shift: 1 | -1) =>
    save("", { kind: "rankCircle", code, shift });
  return (
    <section className="pp-box nm-groups">
      <div className="pp-bar">
        {editor && (
          <>
            <button
              className="pp-chip"
              aria-pressed={!mine}
              onClick={() => go({ mine: "" })}
            >
              Tất cả nhóm
            </button>
            <button
              className="pp-chip"
              aria-pressed={mine}
              onClick={() => go({ mine: "1" })}
            >
              Nhóm của tôi
            </button>
          </>
        )}
        {mine && <b>{nameOf(people, me)}</b>}
        <span className="pp-grow" />
        {editor && <><DispatchLink /><button className="ts-btn" onClick={()=>go({life:"capacity"})}>Định biên nhóm</button></>}
        {editor && (
          <button className="ts-btn" onClick={() => go({ tab: "org" })}>
            <Network size={17} /> Sơ đồ tổ chức
          </button>
        )}
        {editor && (
          <button
            className="ts-btn"
            disabled={!groups.length}
            onClick={() =>
              download("Nhom-nhan-su", [
                [
                  "Mã",
                  "Tên nhóm",
                  "Loại",
                  "Trưởng nhóm",
                  "Thành viên đang làm",
                ],
                ...groups.map((g) => [
                  g.id,
                  g.name,
                  g.kind,
                  nameOf(people, g.lead),
                  String(subset(g).length),
                ]),
              ])
            }
          >
            Xuất tổng hợp
          </button>
        )}
        {scope.canCreate && (
          <button className="ts-btn ts-main" onClick={() => select("+")}>
            <Plus size={16} />
            Thêm nhóm
          </button>
        )}
      </div>
      <div className="pp-bar">
        <label className="pp-search">
          <Search size={16} />
          <input
            type="search"
            aria-label="Tìm nhóm"
            value={q}
            onChange={(e) => find(e.target.value)}
            placeholder="Tên nhóm, mã hoặc trưởng nhóm"
          />
        </label>
        <select
          aria-label="Lọc loại nhóm"
          value={kind}
          onChange={(e) => type(e.target.value)}
        >
          <option value="">Tất cả loại nhóm</option>
          {teamKinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <span className="pp-grow" />
        <span>
          {groups.length} nhóm · {covered.length} người không trùng
        </span>
        {scope.admin && !!noLead && <b>{noLead} nhóm thiếu trưởng nhóm</b>}
      </div>
      <div className="pp-team-grid">
        {groups.map((g) => {
          const active = subset(g),
            i = scope.groups.indexOf(g);
          const Icon = [Building2, MapPin, HardHat, Users][
            teamKinds.indexOf(g.kind)
          ];
          return (
            <div
              className="nm-line pp-team"
              key={g.id}
              onClick={(event) => {
                if (!(event.target as Element).closest("button")) select(g.id);
              }}
            >
              <button className="nm-person" onClick={() => select(g.id)}>
                <span className={"nm-icon nm-" + teamKinds.indexOf(g.kind)}>
                  <Icon size={19} />
                </span>
                <span>
                  {g.name}
                  <small>
                    {g.kind} · {g.id}
                  </small>
                </span>
              </button>
              <span className="pp-lead">
                Trưởng nhóm · <b>{nameOf(people, g.lead)}</b>
                {g.delegated && <small>Đã giao quản lý nhóm</small>}
              </span>
              <button
                className="nm-stack"
                aria-label={"Xem " + active.length + " thành viên " + g.name}
                onClick={() => select(g.id)}
              >
                {active.slice(0, 4).map((p) => (
                  <i key={p.id} className="vk-gAvatar">
                    {editor ? (
                      <PersonImage token={photoOf(p, "avatar")?.file.key}>
                        {initials(p.name)}
                      </PersonImage>
                    ) : (
                      initials(p.name)
                    )}
                  </i>
                ))}
                <b>{active.length} thành viên{editor && d.teamTargets?.[g.id] !== undefined && " · Chỉ tiêu " + d.teamTargets[g.id]}</b>
              </button>
              <div className="nm-actions">
                {scope.admin && !kind && !q && !mine && (
                  <>
                    <button
                      aria-label={"Đưa lên " + g.name}
                      disabled={i === 0}
                      onClick={() => move(g.id, -1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      aria-label={"Đưa xuống " + g.name}
                      disabled={i === scope.groups.length - 1}
                      onClick={() => move(g.id, 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                  </>
                )}
                <button
                  aria-label={"Mở " + g.name}
                  onClick={() => select(g.id)}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {!groups.length && <p className="pp-bar">Chưa có nhóm phù hợp.</p>}
      {editor && (
        <div className="pp-bar">
          <b>Liên kết công việc</b>
          {[
            ["business", "CRM"],
            ["chat", "Chat"],
            ["workflow", "Quy trình"],
            ["hr", "Chấm công"],
            ["business#crm-reports", "Báo cáo"],
          ].map(([app, title]) => (
            <a
              key={app}
              className="pp-link"
              href={
                link(app.split("#")[0]) +
                (app.includes("#") ? "#crm-reports" : "")
              }
            >
              {title} ↗
            </a>
          ))}
          <small>
            Mở theo quyền của từng ứng dụng. Nhóm không cấp thêm quyền.
          </small>
        </div>
      )}
      {(selected || (current === "+" && scope.canCreate)) && (
        <GroupPanel
          key={current}
          initial={selected || empty}
          create={!selected}
          scope={scope}
          people={people}
          close={() => select("")}
        />
      )}
    </section>
  );
}
function GroupPanel({
  initial,
  scope,
  people,
  close,
  create,
}: {
  initial: Circle;
  scope: ReturnType<typeof groupScope>;
  people: Row[];
  close: () => void;
  create: boolean;
}) {
  const { go, editor, save, error, role } = useDesk();
  const [editing, setEdit] = useState(create),
    [g, set] = useState(initial),
    [query, find] = useState("");
  const patch = (p: Partial<Circle>) => set({ ...g, ...p });
  const members = people.filter((p) => g.members.includes(p.id));
  const options = people.filter(
    (p) =>
      scope.allowed.has(p.id) &&
      (scope.admin || create || initial.members.includes(p.id)),
  );
  const added = members.filter((p) => !initial.members.includes(p.id));
  const removed = initial.members.filter((id) => !g.members.includes(id));
  const outside = g.members.filter((id) => !options.some((p) => p.id === id));
  const dirty = JSON.stringify(g) !== JSON.stringify(initial);
  const membersChange = (ids: string[]) =>
    patch({
      members: ids,
      ...(!ids.includes(g.lead) ? { lead: "", delegated: false } : {}),
    });
  const editable = create ? scope.canCreate : scope.editable(initial);
  return (
    <Drawer
      title={create ? "Thêm nhóm" : editing ? "Chỉnh sửa nhóm" : initial.name}
      close={close}
      dirty={dirty}
      error={error}
    >
      <div className="ts-body nm-body">
        {editing && editable ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await save("", { kind: "circle", create, value: g })) close();
            }}
          >
            <div className="nm-grid">
              <label>
                Mã nhóm *
                <input
                  required
                  disabled={!create}
                  value={g.id}
                  placeholder="VD NHOM_01"
                  minLength={2}
                  maxLength={24}
                  pattern="[A-Z0-9][A-Z0-9_\-]{1,23}"
                  onChange={(e) =>
                    patch({ id: e.target.value.trim().toUpperCase() })
                  }
                />
              </label>
              <label>
                Loại nhóm
                <select
                  value={g.kind}
                  onChange={(e) =>
                    patch({ kind: e.target.value as Circle["kind"] })
                  }
                >
                  {teamKinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Tên nhóm *
              <input
                required
                value={g.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>
              Mô tả
              <input
                value={g.description}
                maxLength={240}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </label>
            <PeoplePicker
              people={options}
              selected={g.members}
              onChange={membersChange}
              keep={scope.admin ? "" : role}
            />
            {outside.length > 0 && (
              <button
                type="button"
                className="ts-btn"
                onClick={() =>
                  membersChange(
                    members
                      .filter((p) => scope.allowed.has(p.id))
                      .map((p) => p.id),
                  )
                }
              >
                Gỡ {outside.length} người không còn trong phạm vi
              </button>
            )}
            <label>
              Trưởng nhóm
              <select
                aria-label="Trưởng nhóm"
                value={g.lead}
                disabled={!scope.admin}
                onChange={(e) =>
                  patch({ lead: e.target.value, delegated: false })
                }
              >
                <option value="">Chưa chỉ định</option>
                {members.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.id}
                  </option>
                ))}
              </select>
            </label>
            {scope.admin && (
              <label className="ts-check">
                <input
                  type="checkbox"
                  checked={g.delegated}
                  disabled={!g.lead}
                  onChange={(e) => patch({ delegated: e.target.checked })}
                />
                Giao trưởng nhóm quản lý thành viên trong phạm vi nhóm
              </label>
            )}
            <div className="nm-impact">
              <b>Sau khi lưu · {members.length} người</b>
              <div>
                Thêm {added.length} {added.map((p) => p.name).join(", ")}
              </div>
              <div>
                Gỡ {removed.length}{" "}
                {removed.map((id) => nameOf(people, id)).join(", ")}
              </div>
              {g.lead !== initial.lead && (
                <div>
                  Trưởng nhóm · {nameOf(people, initial.lead)} →{" "}
                  {nameOf(people, g.lead)}
                </div>
              )}
              <small>
                Giữ nguyên quản lý chính và quyền xem dữ liệu của từng người.
              </small>
            </div>
            <div className="nm-actions">
              <button
                type="button"
                className="ts-btn"
                onClick={() => {
                  if (create) close();
                  else {
                    set(initial);
                    setEdit(false);
                  }
                }}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="ts-btn ts-main"
                disabled={!dirty || !!outside.length}
              >
                Lưu nhóm
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="pp-bar">
              <b>
                {g.id} · {g.kind}
              </b>
              <span className="pp-grow" />
              {editable && (
                <button className="ts-btn" onClick={() => setEdit(true)}>
                  <Pencil size={15} />
                  Sửa nhóm
                </button>
              )}
            </div>
            {g.description && <p>{g.description}</p>}
            <div className="nm-impact">
              Trưởng nhóm · {nameOf(people, g.lead)}
              <br />
              {members.length} thành viên đang làm
              {editor && (
                <small>
                  {members.filter((p) => !p.manager).length} thiếu quản lý chính
                  ·{" "}
                  {
                    members.filter((p) => p.contract?.kind === "Thử việc")
                      .length
                  }{" "}
                  thử việc
                </small>
              )}
            </div>
            {editor && (
              <button
                className="pp-link"
                onClick={() => go({ tab: "list", circle: g.id })}
              >
                Mở danh sách theo nhóm →
              </button>
            )}
            <input
              type="search"
              aria-label="Tìm trong nhóm"
              placeholder="Tìm trong nhóm"
              value={query}
              onChange={(e) => find(e.target.value)}
            />
            {members
              .filter((p) => matches(query, p.id, p.name, p.title))
              .map((p) => (
                <div key={p.id} className="pp-bar">
                  <span className="pp-avatar">{initials(p.name)}</span>
                  <span>
                    {p.name}
                    <small>{p.title}</small>
                  </span>
                  <span className="pp-grow" />
                  {(editor || role === p.id) && (
                    <button
                      className="pp-link"
                      onClick={() => go({ tab: "list", view: p.id })}
                    >
                      Mở hồ sơ
                    </button>
                  )}
                </div>
              ))}
          </>
        )}
      </div>
    </Drawer>
  );
}
export function MemberName({ p, quick, showCode }: { p: Row; quick: () => void; showCode?: boolean }) {
  const { open } = useDesk();
  return (
    <div className="nm-person" onClick={(e) => e.stopPropagation()}>
      <button
        className={"pp-avatar " + p.org}
        aria-label={"Xem nhanh " + p.name}
        onClick={quick}
      >
        <PersonImage token={photoOf(p, "avatar")?.file.key}>
          {initials(p.name)}
        </PersonImage>
      </button>
      <button className="pp-user" onClick={() => open(p.id)}>
        {p.name}
        <small>{showCode && p.id + " · "}{p.title}</small>
      </button>
    </div>
  );
}
export function MemberQuick({ p, close }: { p: Row; close: () => void }) {
  const { rows, d, save, error, go, edit, open, editor, book, today } =
    useDesk();
  const reports = [p.manager, ...(d.partners?.[p.id] ?? [])];
  const contacts = scoped(book, "hr", today)
    .filter((x) => x.active && reports.includes(x.id))
    .map(({ id, name, title }) => ({ id, name, title }));
  const options = rows.filter(
    (r) => r.active && r.id !== p.id && r.id !== p.manager,
  );
  const before = (d.partners?.[p.id] || []).filter((id) =>
    options.some((r) => r.id === id),
  );
  const [ids, set] = useState(before),
    [editing, toggle] = useState(false);
  const dirty = JSON.stringify(before) !== JSON.stringify(ids);
  const groups = circleList(d).filter(
    (g) => g.members.includes(p.id) && p.active,
  );
  return (
    <Drawer title={p.name} dirty={dirty} close={close} error={error}>
      <div className="ts-body nm-body">
        <div className="pp-bar">
          <b>
            {p.id} · {p.title}
          </b>
          <Status p={p} />
        </div>
        <span>
          {p.department} · {p.branch}
        </span>
        <span>
          {p.info.details?.workEmail || "Chưa có email công ty"} ·{" "}
          {p.info.details?.phone || "Chưa có điện thoại"}
        </span>
        <div className="nm-impact">
          Quản lý chính · {nameOf(contacts, p.manager)}
          {!editor && (
            <small>
              Quản lý phối hợp ·{" "}
              {contacts
                .filter((x) => x.id !== p.manager)
                .map((x) => x.name)
                .join(", ") || "Chưa chỉ định"}
            </small>
          )}
          {editor && p.active && (
            <div>
              <button
                className="pp-link"
                onClick={() => {
                  close();
                  edit({ id: p.id, action: "order", kind: "Bổ nhiệm" });
                }}
              >
                Lập quyết định thay đổi
              </button>
            </div>
          )}
        </div>
        {editor && p.active && (
          <>
            <b>Quản lý phối hợp</b>
            {editing ? (
              <>
                <PeoplePicker people={options} selected={ids} onChange={set} />
                <small>Phối hợp không thay người duyệt chính.</small>
                <button
                  className="ts-btn ts-main"
                  disabled={!dirty}
                  onClick={async () => {
                    if (await save(p.id, { kind: "partners", ids }))
                      toggle(false);
                  }}
                >
                  Lưu quản lý phối hợp
                </button>
              </>
            ) : (
              <>
                <span>
                  {before.map((id) => nameOf(rows, id)).join(", ") ||
                    "Chưa chỉ định"}
                </span>
                <button className="pp-link" onClick={() => toggle(true)}>
                  Chọn quản lý phối hợp
                </button>
              </>
            )}
          </>
        )}
        {!dirty && (
          <>
            <div className="pp-bar">
              {groups.map((g) => (
                <button
                  className="pp-chip"
                  key={g.id}
                  onClick={() => {
                    close();
                    go({ tab: "list", circle: g.id });
                  }}
                >
                  {g.name}
                </button>
              ))}
            </div>
            <button
              className="ts-btn ts-main"
              onClick={() => {
                close();
                open(p.id);
              }}
            >
              Mở hồ sơ đầy đủ
            </button>
          </>
        )}
      </div>
    </Drawer>
  );
}
