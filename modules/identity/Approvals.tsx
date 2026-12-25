"use client";
import { useCallback, useEffect, useState } from "react";
import { auth, fromInput, is, message, moment, openPage } from "./client";
import { useCommands } from "./commands";
import { delegable, dueNote, highRoles } from "./logic";
import { kindNames, positionNames, type ApprovalItem, type Role, type Work, type WorkCommand } from "./types";

type Ask = { kind: "accept" | "reject"; item: ApprovalItem } | { kind: "delegate" };
const states = { open: "Đang chờ", approved: "Đã duyệt", rejected: "Trả lại", void: "Hết hiệu lực" } as const;
const peopleWork = { save: "Cấp vai trò hoặc đổi email", google: "Gỡ tài khoản Google", return: "Cho quay lại làm việc" } as const;
const roleList = (roles: Role[] | null) =>
  roles?.map((r) => positionNames[r.role] + (r.team ? " (" + r.team + ")" : "")).join(", ") || "không có vai trò";
const name = (x: ApprovalItem) => (x.body ? peopleWork[x.body.op] : kindNames[x.kind]);

function Change({ item }: { item: ApprovalItem }) {
  const b = item.body;
  if (!b) return null;
  return (
    <>
      {b.op === "save" && b.before && b.before.name !== item.title && (
        <small>
          Tên: {item.title} <b>· đang là {b.before.name}</b>
        </small>
      )}
      <small>
        Email: {b.mail}
        {b.before && b.before.mail !== b.mail && <b> · đang là {b.before.mail}</b>}
      </small>
      {b.op === "save" && (
        <small>
          Vai trò: {roleList(b.roles)}
          {b.before ? " · đang là " + roleList(b.before.roles) : " · người mới"}
        </small>
      )}
      {b.op !== "save" && b.before && <small>Vai trò: {roleList(b.before.roles)}</small>}
      {b.op === "google" && <small>Sau khi gỡ, ai đăng nhập bằng đúng email trên sẽ dùng tài khoản này.</small>}
      {b.why && <small>Lý do: {b.why}</small>}
    </>
  );
}

export function Approvals() {
  const [data, setData] = useState<Work>();
  const [down, setDown] = useState("");
  const [ask, setAsk] = useState<Ask>();
  const load = useCallback(
    () =>
      auth<Work>("approvals").then(setData, (e) => {
        if (is(e, "NO_SESSION")) openPage("/dang-nhap?ve=/tai-khoan/duyet");
        else setDown(message(e));
      }),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const { run, busy, done, problem, dialog } = useCommands<WorkCommand>("approvals", load, () => setAsk(undefined));
  if (!data)
    return down ? (
      <p role="alert" className="id-error">
        {down}
      </p>
    ) : (
      <p role="status">Đang tải…</p>
    );
  const { role, inbox, sent, delegations, choices } = data;
  return (
    <>
      {!ask && problem}
      <p role="status" className="id-done" hidden={!done}>
        {done}
      </p>
      {role !== "admin" && (
        <section>
          <h2>Chờ bạn quyết định{inbox.length ? " (" + inbox.length + ")" : ""}</h2>
          {!inbox.length && <p>Không có việc nào đang chờ ở vai trò {positionNames[role]}.</p>}
          <ul className="id-list">
            {inbox.map((x) => (
              <li key={x.id}>
                <span>
                  <b>{x.title}</b>
                  <small>
                    {name(x)} · {x.requester ?? "Người gửi"} gửi {moment(x.created)}
                    {x.steps > 1 && " · bước " + x.step + "/" + x.steps}
                  </small>
                  <Change item={x} />
                  {x.mode === "delegate" && <small>Bạn duyệt thay {x.behalf}, theo ủy quyền.</small>}
                  {x.mode === "escalated" && <small>Quá hạn ở {positionNames[x.role]}, chuyển lên bạn.</small>}
                  <small>{dueNote(x, data.now)}</small>
                </span>
                <div className="id-row">
                  <button type="button" onClick={() => setAsk({ kind: "accept", item: x })}>
                    Duyệt
                  </button>
                  <button type="button" className="id-second" onClick={() => setAsk({ kind: "reject", item: x })}>
                    Trả lại
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>Bạn đã gửi</h2>
        {!sent.length && <p>Chưa có việc nào trong 30 ngày qua.</p>}
        <ul className="id-list">
          {sent.map((x) => (
            <li key={x.id}>
              <span>
                <b>{x.title}</b> <span className={"id-state id-" + x.status}>{states[x.status]}</span>
                <small>
                  {kindNames[x.kind]} · gửi {moment(x.created)}
                  {x.status === "open" && " · đang ở " + positionNames[x.role]}
                </small>
                {x.reason && <small>Lý do trả lại: {x.reason}</small>}
              </span>
              {x.status === "open" && x.kind === "people" && (
                <button type="button" className="id-second" disabled={busy} aria-label={"Rút lại " + x.title} onClick={() => void run({ op: "withdraw", id: x.id })}>
                  Rút lại
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {(highRoles.includes(role) || !!delegations.length) && (
        <section>
          <h2>Ủy quyền</h2>
          <p>Khi vắng mặt, giao việc duyệt cho người khác trong một khoảng thời gian. Người đó không xem thêm dữ liệu nào khác và không duyệt được việc của chính mình.</p>
          <ul className="id-list">
            {delegations.map((d) => (
              <li key={d.id}>
                <span>
                  <b>{d.mine ? "Bạn giao cho " + d.person : d.person + " giao cho bạn"}</b>
                  <small>
                    {d.kinds.map((x) => kindNames[x]).join(", ")} · vai trò {positionNames[d.role]}
                  </small>
                  <small>
                    {moment(d.starts)} đến {moment(d.ends)}
                  </small>
                  <small>Lý do: {d.reason}</small>
                </span>
                {d.mine && (
                  <button type="button" className="id-second" disabled={busy} aria-label={"Dừng ủy quyền cho " + d.person} onClick={() => void run({ op: "stop", id: d.id })}>
                    Dừng
                  </button>
                )}
              </li>
            ))}
          </ul>
          {highRoles.includes(role) &&
            (choices.length ? (
              <button type="button" className="id-second" onClick={() => setAsk({ kind: "delegate" })}>
                Giao việc duyệt
              </button>
            ) : (
              <p>Chưa có người nào nhận được ủy quyền của vai trò {positionNames[role]}.</p>
            ))}
        </section>
      )}
      {ask?.kind === "delegate" &&
        dialog(
          "Giao việc duyệt",
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run({
                op: "delegate",
                to: String(f.get("to")),
                kinds: delegable[role].filter((x) => f.has(x)),
                starts: fromInput(String(f.get("starts")))!,
                ends: fromInput(String(f.get("ends")))!,
                reason: String(f.get("reason")),
              });
            }}
          >
            <label>
              Người nhận
              <select name="to" required defaultValue="">
                <option value="">Chọn người</option>
                {choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.email})
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend>Loại việc</legend>
              {delegable[role].map((x) => (
                <label key={x} className="id-check">
                  <input type="checkbox" name={x} defaultChecked /> {kindNames[x]}
                </label>
              ))}
            </fieldset>
            <label>
              Từ
              <input name="starts" type="datetime-local" required />
            </label>
            <label>
              Đến
              <input name="ends" type="datetime-local" required />
            </label>
            <label>
              Lý do
              <input name="reason" maxLength={200} required />
            </label>
            <button disabled={busy}>Giao việc</button>
          </form>,
        )}
      {ask &&
        ask.kind !== "delegate" &&
        dialog(
          (ask.kind === "accept" ? "Duyệt: " : "Trả lại: ") + ask.item.title,
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
              void run({ op: "decide", id: ask.item.id, step: ask.item.step, accept: ask.kind === "accept", reason });
            }}
          >
            <p>{name(ask.item)}</p>
            <Change item={ask.item} />
            {ask.kind === "reject" && (
              <label>
                Lý do trả lại
                <input name="reason" maxLength={500} required autoFocus />
              </label>
            )}
            <button disabled={busy}>{ask.kind === "accept" ? "Duyệt" : "Trả lại"}</button>
          </form>,
        )}
    </>
  );
}
