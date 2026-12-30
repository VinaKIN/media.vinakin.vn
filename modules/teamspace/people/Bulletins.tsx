import { useRef, useState } from "react";
import {
  Bell,
  CheckCheck,
  FilePenLine,
  Send,
  ShieldCheck,
  Clock3,
} from "lucide-react";
import { Drawer } from "../Forms";
import { useDesk } from "./Desk";
import { dateVN } from "../logic/model";
import {
  topics,
  changeBoard,
  type Action,
  type Board,
  type Notice,
} from "../../../shared/data/logic/bulletins";
import {
  feedEvent,
  useSystemFeed,
  readBoard,
} from "../../../shared/ui/SystemNotices";
import { approvers } from "../flow/logic/plan";
import { usePinned } from "../../../shared/ui/PersonImage";

export function Bulletins() {
  const { role, editor, demo, today, params, book, go, message, link } =
    useDesk();
  const pinned = usePinned();
  const actor = editor ? params.get("seat") || pinned || "hr" : role;
  const feed = useSystemFeed(actor, demo);
  const [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [dirty, changed] = useState(false),
    [form, edit] = useState<{ rev: number; post?: Board["posts"][number] }>(),
    lock = useRef(false);
  const [filter, select] = useState(""),
    [unread, only] = useState(false);
  const filtered = feed.items.filter(
    (x) => (!filter || x.kind === filter) && (!unread || !feed.read.has(x.key)),
  );
  const managed = actor === "hr" || actor === "director";
  const queue = managed
    ? feed.board.posts.filter((p) => p.state !== "published")
    : [];
  const close = () => {
    edit(undefined);
    changed(false);
    warn("");
  };
  async function save(a: Action, rev: number) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const commit = () => {
        const next = changeBoard(
          readBoard(feed.boardKey),
          actor,
          a,
          today,
          rev,
        );
        localStorage.setItem(feed.boardKey, JSON.stringify(next));
        window.dispatchEvent(new Event(feedEvent));
      };
      if (navigator.locks) await navigator.locks.request(feed.boardKey, commit);
      else commit();
      close();
      message(
        a.action === "approve"
          ? "Đã đăng tin toàn hệ thống"
          : a.action === "submit"
            ? "Đã gửi Giám đốc duyệt"
            : "Đã trả lại Nhân sự",
      );
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Chưa lưu thông báo. Kiểm tra nội dung và bộ nhớ.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function mark(keys: string[]) {
    if (!feed.mark(keys)) warn("Không lưu được trạng thái đã đọc.");
  }
  function visit(n: Notice) {
    mark([n.key]);
    if (n.target === "proposals") {
      go({ tab: "proposals", seat: actor, proposal: n.code ?? "" });
      return;
    }
    if (n.target === "messages") {
      go({ tab: "messages" });
      return;
    }
    const urls = {
      business: link("business") + "#crm-pricing-policy",
      hr: link("hr"),
      payroll: link("payroll") + "?tab=run&as=employee",
      workflow:
        link("workflow") +
        "?tab=work&role=" +
        encodeURIComponent(actor) +
        "&view=" +
        encodeURIComponent(n.code ?? ""),
    };
    if (n.target && n.target !== "news") location.assign(urls[n.target]);
  }
  return (
    <section className="dx">
      <div className="dx-bar">
        <div className="dx-main-title">
          <b>Thông báo toàn hệ thống</b>
          <small>
            {feed.unread.length} chưa đọc · {feed.items.length} thông báo
          </small>
        </div>
        {editor && (
          <label className="dx-seat">
            Vai thử
            <select
              aria-label="Vai trò thông báo"
              value={actor}
              onChange={(e) => {
                select("");
                only(false);
                go({ tab: "notices", seat: e.target.value });
              }}
            >
              <option value="hr">Nhân sự</option>
              {Object.entries(approvers).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
              {book.staff
                .filter((p) => p.phase === 2)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.id}
                  </option>
                ))}
            </select>
          </label>
        )}
        {actor === "hr" && (
          <button
            className="ts-btn ts-main"
            onClick={() => edit({ rev: feed.board.rev })}
          >
            <FilePenLine size={17} />
            Soạn thông báo
          </button>
        )}
      </div>
      {error && !form && (
        <p role="alert" className="ts-error">
          {error}
        </p>
      )}
      {feed.failed && (
        <p role="alert" className="ts-error">
          Có nguồn chưa đọc được. Dữ liệu cũ được giữ lại.
        </p>
      )}
      {queue.length > 0 && (
        <section className="pp-box dx-queue">
          <h3>
            <ShieldCheck size={18} />
            Duyệt thông báo · {queue.length}
          </h3>
          {queue.map((p) => (
            <details key={p.id + "-" + p.version} open={queue.length === 1}>
              <summary>
                {p.title} ·{" "}
                {p.state === "pending" ? "Chờ Giám đốc" : "Đã trả lại"}
              </summary>
              <small>
                {p.kind} · {dateVN(p.day)}
              </small>
              <p>{p.body}</p>
              {p.reason && <p>Lý do trả lại · {p.reason}</p>}
              {actor === "hr" && p.state === "returned" && (
                <button
                  className="ts-btn"
                  onClick={() => edit({ rev: feed.board.rev, post: p })}
                >
                  Sửa và gửi lại
                </button>
              )}
              {actor === "director" && p.state === "pending" && (
                <form
                  className="pp-bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save(
                      {
                        action: "return",
                        id: p.id,
                        reason: String(
                          new FormData(e.currentTarget).get("reason"),
                        ),
                      },
                      feed.board.rev,
                    );
                  }}
                >
                  <input
                    name="reason"
                    placeholder="Lý do nếu trả lại"
                    aria-label="Lý do trả lại"
                    maxLength={260}
                    required
                  />
                  <button disabled={busy} className="ts-btn">
                    Trả lại
                  </button>
                  <button
                    className="ts-btn ts-main"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void save({ action: "approve", id: p.id }, feed.board.rev)
                    }
                  >
                    Duyệt và đăng
                  </button>
                </form>
              )}
            </details>
          ))}
        </section>
      )}
      <div className="dx-frame">
        <div className="dx-filters">
          {["", ...topics].map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => select(k)}
            >
              {k || "Tất cả thông báo"}
              <small>
                {feed.unread.filter((x) => !k || x.kind === k).length}
              </small>
            </button>
          ))}
        </div>
        <div className="dx-body">
          <div className="dx-bar dx-padded">
            <button
              className="ts-btn"
              aria-pressed={unread}
              onClick={() => only(!unread)}
            >
              {unread ? "Xem tất cả" : "Chỉ chưa đọc"}
            </button>
            <button
              className="pp-link"
              disabled={!filtered.some((n) => !feed.read.has(n.key))}
              onClick={() => mark(filtered.map((n) => n.key))}
            >
              <CheckCheck size={16} />
              Đánh dấu đã đọc
            </button>
          </div>
          {filtered.map((n) => (
            <article
              className="dx-news"
              key={n.key}
              data-unread={!feed.read.has(n.key)}
            >
              <Bell size={18} />
              <div>
                <small>
                  {n.kind} · {n.day && dateVN(n.day)}
                </small>
                <b>{n.title}</b>
                {n.body && <p>{n.body}</p>}
              </div>
              {n.target === "news" && feed.read.has(n.key) ? (
                <small>Đã đọc</small>
              ) : (
                <button className="pp-link" onClick={() => visit(n)}>
                  {n.target === "news" ? "Đã đọc" : "Mở"}
                </button>
              )}
            </article>
          ))}
          {!filtered.length && (
            <div className="dx-empty">
              <Clock3 size={28} />
              Không có thông báo trong mục này.
            </div>
          )}
        </div>
      </div>
      <p className="dx-foot">
        Chỉ hiển thị thông báo trong bản thử trên trình duyệt này. Thông tin
        lương và chấm công chỉ hiện khi mã nhân viên khớp.
      </p>
      {form && (
        <Drawer
          title="Soạn thông báo"
          close={close}
          dirty={dirty}
          error={error}
        >
          <form
            className="ts-body dx-create"
            onChange={() => changed(true)}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void save(
                {
                  action: "submit",
                  id: form.post?.id,
                  title: String(f.get("subject")),
                  body: String(f.get("body")),
                  kind: f.get("kind") as (typeof topics)[number],
                },
                form.rev,
              );
            }}
          >
            <div className="pp-info">
              Người nhận là toàn công ty. Giám đốc duyệt trước khi đăng. Không
              đưa thông tin cá nhân hay số tiền lương vào nội dung.
            </div>
            <label>
              Chuyên mục
              <select name="kind" defaultValue={form.post?.kind}>
                {topics.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Tiêu đề
              <input
                required
                name="subject"
                maxLength={100}
                defaultValue={form.post?.title}
              />
            </label>
            <label>
              Nội dung
              <textarea
                required
                name="body"
                maxLength={1600}
                rows={7}
                defaultValue={form.post?.body}
              />
            </label>
            <button className="ts-btn ts-main" disabled={busy}>
              <Send size={16} />
              Gửi Giám đốc duyệt
            </button>
          </form>
        </Drawer>
      )}
    </section>
  );
}
