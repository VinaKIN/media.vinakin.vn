"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { fold } from "../../lib/group/chat-work";
import { auth, is, message, moment, openPage } from "./client";
import { positionNames, type PeopleCommand, type Person, type Position, type Team } from "./types";

type Data = { people: Person[]; teams: Team[] };
type Ask =
  | { kind: "edit"; person?: Person }
  | { kind: "team" }
  | { kind: "reason"; title: string; note: string; command: (reason: string) => PeopleCommand };
const states = { active: "Đang dùng", locked: "Đã khóa", left: "Đã nghỉ" } as const;
const staffRoles: Position[] = ["director", "manager", "sale"];
const needsTeam = (role: Position) => role === "manager" || role === "sale";

// Ô ngày giờ của trình duyệt theo giờ Việt Nam, bất kể máy đặt múi giờ nào.
const toInput = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16) : "");
const fromInput = (value: string) => (value ? new Date(value + ":00+07:00").toISOString() : null);

function Box({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="id-dialog" aria-label={title} onCancel={(e) => (e.preventDefault(), close())}>
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}

function Editor({ person, teams, busy, save }: { person?: Person; teams: Team[]; busy: boolean; save: (c: PeopleCommand) => void }) {
  const [kind, setKind] = useState(person?.kind ?? "staff");
  const [roles, setRoles] = useState<Position[]>(person?.roles.map((r) => r.role).filter((r) => r !== "admin") ?? ["sale"]);
  const [error, setError] = useState("");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const picked = kind === "admin" ? (["admin"] as Position[]) : staffRoles.filter((r) => roles.includes(r));
    if (!picked.length) return setError("Chọn ít nhất một vai trò.");
    save({
      op: "save",
      id: person?.id ?? null,
      version: person?.version ?? null,
      name: String(f.get("name")),
      email: String(f.get("email")),
      kind,
      showroom: String(f.get("showroom")),
      leaves: fromInput(String(f.get("leaves"))),
      roles: picked.map((role) => ({ role, team: needsTeam(role) ? String(f.get("team-" + role)) : null })),
    });
  }
  return (
    <form id="id-form" onSubmit={submit}>
      <label>
        Họ và tên
        <input name="name" defaultValue={person?.name} maxLength={120} required autoFocus />
      </label>
      <label>
        Email công ty
        <input name="email" type="email" defaultValue={person?.email} maxLength={254} required aria-describedby="id-mail" />
      </label>
      <small id="id-mail">
        {person?.linked ? "Đã gắn với tài khoản Google. Đổi email ở đây không đổi người đăng nhập." : "Người này vào được CRM từ lần đăng nhập đầu tiên bằng đúng email này."}
      </small>
      {!person && (
        <fieldset>
          <legend>Loại tài khoản</legend>
          <label className="id-check">
            <input type="radio" name="kind" checked={kind === "staff"} onChange={() => setKind("staff")} /> Nhân viên
          </label>
          <label className="id-check">
            <input type="radio" name="kind" checked={kind === "admin"} onChange={() => setKind("admin")} /> Quản trị, chỉ quản lý người dùng
          </label>
        </fieldset>
      )}
      {kind === "staff" && (
        <fieldset>
          <legend>Vai trò</legend>
          {staffRoles.map((role) => (
            <div key={role} className="id-role">
              <label className="id-check">
                <input
                  type="checkbox"
                  checked={roles.includes(role)}
                  onChange={(e) => setRoles((old) => (e.target.checked ? [...old, role] : old.filter((x) => x !== role)))}
                />{" "}
                {positionNames[role]}
              </label>
              {needsTeam(role) && roles.includes(role) && (
                <select name={"team-" + role} aria-label={"Đội của vai trò " + positionNames[role]} defaultValue={person?.roles.find((r) => r.role === role)?.team ?? ""} required>
                  <option value="">Chọn đội</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
          {!teams.length && <small>Chưa có đội nào. Đóng hộp này và bấm “Thêm đội” trước.</small>}
        </fieldset>
      )}
      <label>
        Showroom, nếu có
        <input name="showroom" defaultValue={person?.showroom ?? ""} maxLength={80} />
      </label>
      <label>
        Nghỉ việc từ, nếu đã biết
        <input name="leaves" type="datetime-local" defaultValue={toInput(person?.leaves_at ?? null)} />
      </label>
      <small>Đúng giờ này tài khoản tự ngừng, giờ Việt Nam.</small>
      <p role="alert" className="id-error" hidden={!error}>
        {error}
      </p>
      <button disabled={busy}>Lưu</button>
    </form>
  );
}

export function People() {
  const [data, setData] = useState<Data>();
  const [ask, setAsk] = useState<Ask>();
  const [waiting, setWaiting] = useState<PeopleCommand>();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, hold] = useState(false);
  const [query, setQuery] = useState("");
  const load = useCallback(
    () =>
      auth<Data>("people").then(setData, (e) => {
        if (is(e, "NO_SESSION")) openPage("/dang-nhap?ve=/tai-khoan/nguoi-dung");
        else setError(message(e));
      }),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return data?.people.filter((p) => fold(p.name + " " + p.email).includes(q)) ?? [];
  }, [data, query]);
  const teams = new Map(data?.teams.map((t) => [t.id, t.name]));

  async function run(command: PeopleCommand) {
    if (busy) return;
    hold(true);
    setError("");
    setDone("");
    try {
      await auth("people", command);
      setAsk(undefined);
      setWaiting(undefined);
      setDone("Đã lưu.");
      await load();
    } catch (e) {
      // Giữ nguyên việc đang làm, hỏi mã rồi làm tiếp.
      if (is(e, "REAUTH_REQUIRED")) setWaiting(command);
      else {
        setError(message(e));
        if (is(e, "CONFLICT")) {
          setAsk(undefined);
          await load();
        }
      }
    } finally {
      hold(false);
    }
  }
  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code")).trim();
    const command = waiting;
    if (busy || !command) return;
    hold(true);
    setError("");
    let ok = false;
    try {
      await auth("confirm", { code });
      ok = true;
    } catch (x) {
      setError(message(x));
    } finally {
      hold(false);
    }
    if (ok) {
      setWaiting(undefined);
      await run(command);
    }
  }
  const close = () => {
    setAsk(undefined);
    setWaiting(undefined);
    setError("");
  };
  const problem = (
    <p role="alert" className="id-error" hidden={!error}>
      {error}
    </p>
  );
  if (!data) return error ? problem : <p role="status">Đang tải…</p>;
  return (
    <>
      {!ask && problem}
      <p role="status" className="id-done" hidden={!done}>
        {done}
      </p>
      <div className="id-tools">
        <label>
          <span className="id-hidden">Tìm người</span>
          <input type="search" placeholder="Tìm theo tên hoặc email" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" onClick={() => setAsk({ kind: "edit" })}>
          Thêm người
        </button>
        <button type="button" className="id-second" onClick={() => setAsk({ kind: "team" })}>
          Thêm đội
        </button>
      </div>
      <p>
        {shown.length} người{data.teams.length ? " · Đội: " + data.teams.map((t) => t.name).join(", ") : " · Chưa có đội"}
      </p>
      <ul className="id-list id-people">
        {shown.map((p) => {
          const reason = (title: string, note: string, command: (reason: string) => PeopleCommand) => () =>
            setAsk({ kind: "reason", title, note, command });
          const at = { id: p.id, version: p.version };
          return (
            <li key={p.id}>
              <span>
                <b>{p.name}</b> <span className={"id-state id-" + p.status}>{states[p.status]}</span>
                {p.mine && " · bạn"}
                <small>{p.email}</small>
                <small>
                  {p.roles.map((r) => positionNames[r.role] + (r.team ? " (" + (teams.get(r.team) ?? "đội đã xóa") + ")" : "")).join(", ") || "Chưa có vai trò"}
                  {p.showroom && " · " + p.showroom}
                </small>
                <small>
                  {p.linked ? "Đã đăng nhập lần đầu" : "Chưa đăng nhập lần nào"}
                  {p.factor && " · đã cài mã 6 số"}
                  {p.leaves_at && " · nghỉ từ " + moment(p.leaves_at)}
                </small>
              </span>
              {!p.mine && (
                <div className="id-row">
                  {p.status !== "left" && (
                    <button type="button" className="id-second" onClick={() => setAsk({ kind: "edit", person: p })}>
                      Sửa
                    </button>
                  )}
                  {p.status === "active" ? (
                    <button
                      type="button"
                      className="id-second"
                      onClick={reason("Khóa " + p.name, "Mọi máy của người này mất phiên ngay. Nhớ khóa cả tài khoản Google.", (why) => ({ op: "state", ...at, status: "locked", reason: why }))}
                    >
                      Khóa
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="id-second"
                      onClick={reason("Mở lại " + p.name, "Người này đăng nhập lại được với vai trò đang ghi.", (why) => ({ op: "state", ...at, status: "active", reason: why }))}
                    >
                      Mở lại
                    </button>
                  )}
                  {p.status !== "left" && (
                    <details>
                      <summary>Thêm</summary>
                      {p.factor && (
                        <button
                          type="button"
                          className="id-second"
                          onClick={reason("Đặt lại mã 6 số của " + p.name, "Dùng khi mất điện thoại. Người này phải đăng nhập và cài mã lại.", (why) => ({ op: "reset", ...at, what: "factor", reason: why }))}
                        >
                          Đặt lại mã 6 số
                        </button>
                      )}
                      {p.linked && (
                        <button
                          type="button"
                          className="id-second"
                          onClick={reason("Gỡ tài khoản Google của " + p.name, "Lần đăng nhập kế tiếp bằng đúng email đang ghi sẽ gắn lại. Kiểm email trước khi làm.", (why) => ({ op: "reset", ...at, what: "google", reason: why }))}
                        >
                          Gỡ tài khoản Google
                        </button>
                      )}
                      <button
                        type="button"
                        className="id-second"
                        onClick={reason("Cho " + p.name + " nghỉ hẳn", "Email này sẽ cấp được cho người khác. Hồ sơ và lịch sử được giữ.", (why) => ({ op: "state", ...at, status: "left", reason: why }))}
                      >
                        Nghỉ hẳn
                      </button>
                    </details>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!shown.length && <p>Không có người nào khớp. Thử tên khác hoặc xóa ô tìm.</p>}
      {ask && (
        <Box title={ask.kind === "edit" ? (ask.person ? "Sửa " + ask.person.name : "Thêm người") : ask.kind === "team" ? "Thêm đội" : ask.title} close={close}>
          {waiting && (
            <form onSubmit={(e) => void confirm(e)}>
              <p>Việc này cần xác nhận. Nhập mã 6 số trên điện thoại, hoặc một mã dự phòng. Chưa cài thì vào trang Tài khoản để cài.</p>
              <label>
                Mã xác nhận
                <input name="code" autoComplete="one-time-code" minLength={6} maxLength={80} required autoFocus />
              </label>
              <button disabled={busy}>Xác nhận và lưu</button>
            </form>
          )}
          <div hidden={!!waiting}>
            {ask.kind === "edit" ? (
              <Editor person={ask.person} teams={data.teams} busy={busy} save={(c) => void run(c)} />
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = String(new FormData(e.currentTarget).get("text"));
                  void run(ask.kind === "team" ? { op: "team", name: text } : ask.command(text));
                }}
              >
                {ask.kind === "reason" && <p>{ask.note}</p>}
                <label>
                  {ask.kind === "team" ? "Tên đội" : "Lý do"}
                  <input name="text" maxLength={ask.kind === "team" ? 80 : 200} required autoFocus />
                </label>
                <button disabled={busy}>{ask.kind === "team" ? "Thêm" : "Xác nhận"}</button>
              </form>
            )}
          </div>
          {problem}
          <button type="button" className="id-second" onClick={close}>
            Đóng
          </button>
        </Box>
      )}
    </>
  );
}
