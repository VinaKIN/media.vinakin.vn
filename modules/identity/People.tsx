"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { fold } from "../../lib/group/chat-work";
import { auth, fromInput, is, message, moment, openPage, toInput } from "./client";
import { useCommands } from "./commands";
import { highRoles, needsTeam } from "./logic";
import { positionNames, type PeopleCommand, type Person, type Position, type Team } from "./types";

type Data = { people: Person[]; teams: Team[]; holidays: string[] };
type Ask =
  | { kind: "edit"; person?: Person }
  | { kind: "team" }
  | { kind: "holiday"; day?: string }
  | { kind: "reason"; title: string; note: string; command: (reason: string) => PeopleCommand };
const states = { active: "Đang dùng", locked: "Đã khóa", left: "Đã nghỉ" } as const;
const staffRoles: Position[] = ["director", "manager", "sale", "accountant", "warehouse"];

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
        {person?.linked ? "Đã gắn với tài khoản Google. Đổi email thì người này bị đăng xuất và phải vào lại bằng email mới." : "Dùng đúng email Google công ty. Khi bật xác nhận lần đầu, người mới phải nhập thêm mã từ hộp thư này."}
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
          {roles.some((x) => highRoles.includes(x)) && <small>Vai trò Giám đốc, QLKD, Kế toán có hiệu lực khi Giám đốc xác nhận.</small>}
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
  const [down, setDown] = useState("");
  const [query, setQuery] = useState("");
  const load = useCallback(
    () =>
      auth<Data>("people").then(setData, (e) => {
        if (is(e, "NO_SESSION")) openPage("/dang-nhap?ve=/tai-khoan/nguoi-dung");
        else setDown(message(e));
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

  const { run, busy, done, problem, dialog } = useCommands<PeopleCommand>("people", load, () => setAsk(undefined));
  if (!data)
    return down ? (
      <p role="alert" className="id-error">
        {down}
      </p>
    ) : (
      <p role="status">Đang tải…</p>
    );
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
        <Link href="/tai-khoan/duyet" prefetch={false}>Việc chờ Giám đốc xác nhận</Link>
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
                  {p.invitation && p.status === "active" && !p.linked && " · " + ({
                    queued: "Thư mời chờ gửi", sending: "Đang gửi thư mời",
                    sent: "Kênh gửi đã nhận thư mời", failed: "Gửi thư mời thất bại",
                  })[p.invitation]}
                  {p.factor && " · đã cài mã 6 số"}
                  {p.leaves_at && " · nghỉ từ " + moment(p.leaves_at)}
                </small>
              </span>
              {!p.mine && (
                <div className="id-row">
                  {!p.linked && p.status === "active" && (p.invitation === "sent" || p.invitation === "failed") && (
                    <button type="button" className="id-second" disabled={busy} onClick={() => void run({ op: "invite", ...at })}>
                      Gửi lại thư mời
                    </button>
                  )}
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
      <section>
        <h2>Ngày lễ</h2>
        <p>Hạn 24 giờ của việc chờ duyệt không tính các ngày này. Trưa thứ Bảy đến 8 giờ sáng thứ Hai đã tự trừ.</p>
        <ul className="id-list">
          {data.holidays.map((day) => (
            <li key={day}>
              <span>{day.split("-").reverse().join("/")}</span>
              <button type="button" className="id-second" aria-label={"Bỏ ngày lễ " + day.split("-").reverse().join("/")} onClick={() => setAsk({ kind: "holiday", day })}>
                Bỏ
              </button>
            </li>
          ))}
        </ul>
        {!data.holidays.length && <p>Chưa cấu hình ngày lễ nào.</p>}
        <button type="button" className="id-second" onClick={() => setAsk({ kind: "holiday" })}>
          Thêm ngày lễ
        </button>
      </section>
      {ask &&
        dialog(
          ask.kind === "edit" ? (ask.person ? "Sửa " + ask.person.name : "Thêm người") : ask.kind === "team" ? "Thêm đội" : ask.kind === "holiday" ? (ask.day ? "Bỏ ngày lễ" : "Thêm ngày lễ") : ask.title,
          ask.kind === "edit" ? (
            <Editor person={ask.person} teams={data.teams} busy={busy} save={(c) => void run(c)} />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const text = String(new FormData(e.currentTarget).get("text"));
                void run(ask.kind === "team" ? { op: "team", name: text } : ask.kind === "holiday" ? { op: "holiday", day: text, off: !ask.day } : ask.command(text));
              }}
            >
              {ask.kind === "reason" && <p>{ask.note}</p>}
              <label>
                {ask.kind === "team" ? "Tên đội" : ask.kind === "holiday" ? "Ngày" : "Lý do"}
                {ask.kind === "holiday" ? (
                  <input name="text" type="date" defaultValue={ask.day} readOnly={!!ask.day} required autoFocus />
                ) : (
                  <input name="text" maxLength={ask.kind === "team" ? 80 : 200} required autoFocus />
                )}
              </label>
              <button disabled={busy}>{ask.kind === "team" || (ask.kind === "holiday" && !ask.day) ? "Thêm" : "Xác nhận"}</button>
            </form>
          ),
        )}
    </>
  );
}
