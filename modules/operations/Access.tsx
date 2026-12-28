import { useState } from "react";
import { regions, sellers } from "../settings/logic/territories";
import {
  brands,
  channels,
  rights,
  pairs,
  clients,
  matches,
  subjectOf,
  canSee,
  type Grant,
  type Book,
} from "./logic/control";
import { Intake } from "./Channels";
import type { Context } from "./state";

export function Grants({ ctx }: { ctx: Context }) {
  const { book, env, commit } = ctx;
  const { role, day, areas } = env;
  const [region, set] = useState("Bắc"),
    [city, pick] = useState(""),
    [preview, show] = useState<Grant>();
  const [message, warn] = useState("");
  const names = (g: Grant) =>
    g.subject === "PGD"
      ? "Phó Giám đốc"
      : sellers.find((s) => subjectOf(s.name) === g.subject)?.name;
  const team = (g: Grant) =>
    role !== "manager" ||
    sellers.some((s) => s.team === env.team && subjectOf(s.name) === g.subject);
  const card = (g: Grant) => (
    <div>
      <strong>
        {names(g)} · {g.brand}
      </strong>
      <p>
        Miền {g.zone} {g.city} {g.ward} · {g.start} đến trước {g.end}
      </p>
      <small>{g.rights.map((r) => rights[r]).join(" · ")}</small>
    </div>
  );
  function impact(grant: Grant, remove: boolean) {
    const person = sellers.find((s) => subjectOf(s.name) === grant.subject);
    const target = {
      ...env,
      role: person ? ("sale" as const) : ("deputy" as const),
      rep: person?.name ?? "",
      day: remove ? day : grant.start > day ? grant.start : day,
    };
    const next: Book = {
      ...book,
      grants: remove
        ? book.grants.filter((g) => JSON.stringify(g) !== JSON.stringify(grant))
        : [...book.grants, grant],
    };
    function count(b: Book) {
      const rows = clients(b, target);
      return [
        rows.length,
        rows.flatMap((c) => c.rows).filter((r) => r.kind === "order").length,
        b.tasks.filter((t) =>
          canSee(b.grants, target, t, target.day, "clients"),
        ).length,
      ];
    }
    const before = count(book),
      after = count(next);
    return (
      <div className="op-impact">
        {["Khách hàng", "Đơn hàng", "Yêu cầu"].map((s, i) => (
          <span key={s}>
            {s}{" "}
            <b>
              {before[i]} → {after[i]}
            </b>
          </span>
        ))}
      </div>
    );
  }
  return (
    <>
      <div className="op-line">
        <a href="#org/territories">Địa bàn và phân công ↗</a>
        <a href="#roles/regional">Chỉ số quản lý miền ↗</a>
        <a href="#org/projects">Công trình liên miền ↗</a>
      </div>
      <div className="op-split">
        <div>
          {role !== "director" && (
            <article>
              <h2>Đề nghị cấp quyền</h2>
              <form
                className="op-form"
                onChange={() => {
                  show(undefined);
                  warn("");
                }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const g = pairs.safeParse({
                    ...Object.fromEntries(data),
                    rights: data.getAll("rights"),
                  });
                  if (g.success) {
                    show(g.data);
                    warn("");
                  } else
                    warn(
                      "Kiểm tra ngày kết thúc, phạm vi và chọn ít nhất một quyền. Nhật ký chỉ dành cho Phó Giám đốc.",
                    );
                }}
              >
                <label>
                  Người được cấp
                  <select name="subject">
                    {role === "admin" && (
                      <option value="PGD">Phó Giám đốc</option>
                    )}
                    {sellers.map((s) =>
                      role === "admin" || s.team === env.team ? (
                        <option key={s.name} value={subjectOf(s.name)}>
                          {s.name} · {s.team}
                        </option>
                      ) : null,
                    )}
                  </select>
                </label>
                <div className="op-line">
                  <label>
                    Thương hiệu
                    <select name="brand">
                      {brands.map((b) => (
                        <option key={b}>{b}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Miền
                    <select
                      name="zone"
                      value={region}
                      onChange={(e) => {
                        set(e.target.value);
                        pick("");
                      }}
                    >
                      {regions.map((z) => (
                        <option key={z}>{z}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Tỉnh, thành phố
                  <select
                    name="city"
                    value={city}
                    onChange={(e) => pick(e.target.value)}
                  >
                    <option value="">Cả miền</option>
                    {areas
                      .filter((a) => a.zone === region && !a.ward)
                      .map((a) => (
                        <option key={a.city}>{a.city}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Xã, phường
                  <select name="ward" key={city}>
                    <option value="">Tất cả trong phạm vi</option>
                    {areas
                      .filter(
                        (a) => a.zone === region && a.ward && a.city === city,
                      )
                      .map((a) => (
                        <option key={a.ward}>{a.ward}</option>
                      ))}
                  </select>
                </label>
                <div className="op-line">
                  <label>
                    Từ ngày
                    <input
                      name="start"
                      type="date"
                      defaultValue={day}
                      required
                    />
                  </label>
                  <label>
                    Hết hiệu lực từ
                    <input name="end" type="date" required />
                  </label>
                </div>
                {Object.entries(rights)
                  .filter(([k]) => k !== "history" || role === "admin")
                  .map(([k, v]) => (
                    <label className="op-check" key={k}>
                      <input
                        name="rights"
                        value={k}
                        type="checkbox"
                        defaultChecked={k === "clients"}
                      />
                      {v}
                    </label>
                  ))}
                <small>
                  Mỗi phiếu chỉ áp dụng cho một cặp thương hiệu và địa bàn. Các
                  quyền tài chính nhạy cảm vẫn bị khóa.
                </small>
                <button>Xem trước tác động</button>
              </form>
              {message && <p role="alert">{message}</p>}
              {preview && (
                <div className="op-box">
                  {card(preview)}
                  {impact(preview, false)}
                  <button
                    className="op-primary"
                    onClick={async () => {
                      if (
                        await commit({
                          op: "propose",
                          grant: preview,
                          remove: false,
                        })
                      )
                        show(undefined);
                    }}
                  >
                    Trình Giám đốc
                  </button>
                </div>
              )}
            </article>
          )}
          <article>
            <h2>Chờ Giám đốc duyệt</h2>
            {!book.requests.some((x) => team(x.grant)) && (
              <p>Không có đề nghị đang chờ.</p>
            )}
            {book.requests
              .filter((x) => team(x.grant))
              .map((x) => (
                <section className="op-box" key={x.id}>
                  <small>
                    {x.remove ? "THU HỒI" : "CẤP QUYỀN"} · #{x.id}
                  </small>
                  {card(x.grant)}
                  {impact(x.grant, x.remove)}
                  {role === "director" && (
                    <div className="op-line">
                      <button
                        onClick={() =>
                          commit({ op: "decide", id: x.id, accept: false })
                        }
                      >
                        Từ chối
                      </button>
                      <button
                        className="op-primary"
                        onClick={() =>
                          commit({ op: "decide", id: x.id, accept: true })
                        }
                      >
                        Duyệt {x.remove ? "thu hồi" : "cấp quyền"}
                      </button>
                    </div>
                  )}
                </section>
              ))}
          </article>
        </div>
        <article>
          <h2>Quyền đã duyệt</h2>
          <p>
            Sale chỉ xem khách được giao trong phạm vi. Quyền của Phó Giám đốc
            có ngày hết hạn.
          </p>
          {book.grants.filter(team).map((g, i) => (
            <section key={i} className="op-box">
              {card(g)}
              <details>
                <summary>Kiểm tra khi thu hồi</summary>
                {impact(g, true)}
                {role !== "director" && (
                  <button
                    onClick={() =>
                      commit({ op: "propose", grant: g, remove: true })
                    }
                  >
                    Đề nghị thu hồi
                  </button>
                )}
              </details>
            </section>
          ))}
        </article>
      </div>
    </>
  );
}
export function Tasks({ ctx }: { ctx: Context }) {
  const { book, env, commit } = ctx;
  const queue = book.tasks
    .map((t, index) => ({ t, index }))
    .filter(
      ({ t }) =>
        ["marketing", "admin", "director"].includes(env.role) ||
        canSee(book.grants, env, t, env.day, "clients"),
    );
  return (
    <div className="op-split">
      {["marketing", "admin"].includes(env.role) && <Intake ctx={ctx} />}
      <article>
        <h2>Tiếp nhận khách · {queue.length}</h2>
        {!queue.length && <p>Chưa có yêu cầu trong phạm vi của bạn.</p>}
        {queue.map(({ t, index }) => (
          <div key={index} className="op-box">
            <strong>
              {channels[t.channel][0]} · {t.brand} · {t.zone}
            </strong>
            <p>
              {t.city || "Chưa có tỉnh"} · {t.rep || "Chưa giao Sale"}
            </p>
            <small>
              {t.stage}
              {t.rep &&
              !book.grants.some((g) =>
                matches(g, t, env.day, subjectOf(t.rep), "clients"),
              )
                ? " · Quyền đã hết hạn"
                : ""}
            </small>
            {t.lead && <p>Mã tiềm năng · {t.lead}</p>}
            {["marketing", "admin"].includes(env.role) &&
              ["Chờ bổ sung", "Chờ phân bổ"].includes(t.stage) && (
                <details>
                  <summary>Bổ sung và phân bổ lại</summary>
                  <form
                    className="op-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      void commit({
                        op: "review",
                        index,
                        city: String(data.get("city")),
                        ward: String(data.get("ward")),
                        contact: true,
                        consent: true,
                        need: true,
                      });
                    }}
                  >
                    <label>
                      Tỉnh, thành phố
                      <select name="city" defaultValue={t.city} required>
                        <option value="">Chọn địa bàn</option>
                        {env.areas
                          .filter((a) => !a.ward && a.zone === t.zone)
                          .map((a) => (
                            <option key={a.city}>{a.city}</option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Xã, phường
                      <input name="ward" defaultValue={t.ward} maxLength={90} />
                    </label>
                    <label className="op-check">
                      <input type="checkbox" required />
                      Đã kiểm tra thông tin, nhu cầu và sự đồng ý liên hệ
                    </label>
                    <button>Chia lại yêu cầu</button>
                  </form>
                </details>
              )}
            {env.role === "sale" &&
              ["Chờ tiếp nhận", "Đã tiếp nhận"].includes(t.stage) && (
                <button onClick={() => commit({ op: "advance", index })}>
                  {t.stage === "Chờ tiếp nhận"
                    ? "Nhận phụ trách"
                    : "Ghi đã liên hệ"}
                </button>
              )}
          </div>
        ))}
      </article>
    </div>
  );
}
