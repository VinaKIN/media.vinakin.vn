import { useState } from "react";
import { Grip, Drop, Heading, Select, Tabs, useStudio } from "./kit";
import {
  assignTime,
  channels,
  stages,
  suggest,
  transition,
  type Post,
} from "./domain";
import { brands } from "./templates";
import { days, clock } from "./mail";
function Distribution({ calendar = false }: { calendar?: boolean }) {
  const { marketing, go } = useStudio();
  if (!marketing) return null;
  const list = marketing.posts.filter(
    (x) => !calendar || x.status === "Đã lên lịch",
  );
  return (
    <details className="vpanel">
      <summary>
        {calendar ? "Lịch đăng đa kênh" : "Bài đa kênh"} · {list.length}
      </summary>
      {list.map((x) => (
        <div key={x.id} className="vrow">
          <b>{x.title}</b>
          <span>
            {x.channel} · {x.status}
          </span>
        </div>
      ))}
      <button onClick={() => go(calendar ? "calendar" : "publish")}>
        Mở {calendar ? "lịch đăng" : "đăng đa kênh"}
      </button>
    </details>
  );
}
export function Production() {
  const { s, user, save, access, notify, focus, marketing, go } = useStudio(),
    [waitingOnly, restrict] = useState(focus === "waiting"),
    [query, search] = useState(""),
    [brand, b] = useState("Thương hiệu"),
    [channel, c] = useState("Kênh"),
    [who, w] = useState("Người viết"),
    [due, d] = useState(""),
    [post, set] = useState<Post>();
  const posts = s.posts.filter(
    (p) =>
      (!waitingOnly || p.stage === 3) &&
      (brand === "Thương hiệu" || brand === p.brand) &&
      (channel === "Kênh" || channel === p.channel) &&
      (who === "Người viết" || who === p.author) &&
      (!due || p.due === due) &&
      p.title.toLowerCase().includes(query.toLowerCase()),
  );
  function move(id: string, to: number) {
    const reason =
      to > 0 &&
      to < 4 &&
      s.posts.filter((x) => x.stage === to).length >= s.limit
        ? prompt("Cột đầy. Ghi lý do vượt giới hạn")
        : "";
    if (reason === null) return;
    void save(
      to === 4 ? "approve" : "write",
      "Chuyển bài " + id + " sang " + stages[to] + " " + reason,
      (x) => transition(x, id, to, user, access("approve"), reason),
    );
  }
  function ai(id: string, i: number) {
    const p = s.posts.find((x) => x.id === id);
    if (!p || p.stage >= 3) return notify("Bài đã trình duyệt được khóa.");
    set({
      ...p,
      ...(i === 3
        ? { cover: "Phối cảnh " + p.brand, alt: p.title }
        : {
            draft:
              [
                "Nghiên cứu đối tượng và nhu cầu",
                "Dàn ý gồm tình huống, giải pháp và lời mời",
                "Khám phá " + p.brand + " cho không gian của bạn",
              ][i] +
              " · " +
              p.title,
          }),
    });
  }
  const agents = [
    "A1 · Nghiên cứu",
    "A2 · Lên kế hoạch",
    "A3 · Soạn bài",
    "A4 · Hình ảnh",
  ];
  return (
    <>
      <Heading
        title="Luồng sản xuất nội dung"
        sub="Kéo bài qua từng bước hoặc dùng nút trên thẻ. Kéo vào trợ lý để xem gợi ý mẫu."
      >
        <button
          aria-pressed={waitingOnly}
          onClick={() => restrict(!waitingOnly)}
        >
          {waitingOnly ? "Xem tất cả bài" : "Chỉ chờ duyệt"}
        </button>
        {marketing && (
          <button onClick={() => go("publish")}>
            Đăng đa kênh ·{" "}
            {marketing.posts.filter((p) => p.status === "Chờ duyệt").length} chờ
            duyệt
          </button>
        )}
        <button
          className="vprimary"
          onClick={() =>
            set({
              id: crypto.randomUUID(),
              stage: 0,
              title: "",
              creator: user,
              reviewed: "",
              assignee: "",
              author: user,
              draft: "",
              brand: "GERTIO",
              channel: "Facebook",
              due: "",
              hours: 2,
              day: -1,
              hour: 8,
              approved: "",
              cover: "",
              alt: "",
              note: "",
            })
          }
        >
          + Thêm ý tưởng
        </button>
      </Heading>
      <div className="vrow">
        <input
          placeholder="Tìm bài…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Select
          value={brand}
          label="Thương hiệu"
          items={["Thương hiệu", ...Object.keys(brands)]}
          on={b}
        />
        <Select
          value={channel}
          label="Kênh"
          items={["Kênh", ...channels]}
          on={c}
        />
        <Select
          value={who}
          label="Người viết"
          items={["Người viết", ...new Set(s.posts.map((p) => p.author))]}
          on={w}
        />
        <input
          aria-label="Hạn"
          type="date"
          value={due}
          onChange={(e) => d(e.target.value)}
        />
      </div>
      <div className="vscroll vboard">
        {stages.map((name, i) => {
          if (waitingOnly && i !== 3) return null;
          const count = s.posts.filter((p) => p.stage === i).length,
            limit = i >= 1 && i <= 3;
          return (
            <Drop
              kind="article"
              cls="vcol"
              label={name}
              key={name}
              onDrop={(id) => move(id, i)}
              invalid={i === 5}
            >
              <h3>
                {name} · {count}
                {limit && "/" + s.limit}
              </h3>
              {limit && count >= s.limit && <mark>Đầy</mark>}
              {posts
                .filter((p) => p.stage === i)
                .map((p) => (
                  <article key={p.id} className="vpanel vstack">
                    <div className="vrow">
                      {i !== 5 && (
                        <Grip id={"article:" + p.id} label={p.title} />
                      )}
                      <small>
                        {p.brand} · {p.channel}
                      </small>
                    </div>
                    {p.cover && (
                      <div
                        className="vart"
                        data-pattern={p.title.length % 4}
                        title={p.alt}
                      />
                    )}
                    <button className="vwtitle" onClick={() => set({ ...p })}>
                      {p.title}
                    </button>
                    <progress max={5} value={i} />
                    <small>
                      {p.author} ·{" "}
                      <span
                        className={
                          p.due &&
                          p.due < new Date().toISOString().slice(0, 10) &&
                          i < 5
                            ? "vred"
                            : ""
                        }
                      >
                        {p.due || "Chưa đặt hạn"}
                      </span>
                    </small>
                    {i === 3 && !p.reviewed && access("content.review") && (
                      <button
                        onClick={() =>
                          save(
                            "content.review",
                            "Sơ duyệt bài " + p.id,
                            (x) => {
                              if ([p.creator, p.author].includes(user))
                                throw Error("Người viết không tự sơ duyệt.");
                              x.posts.find((y) => y.id === p.id)!.reviewed =
                                user;
                            },
                          )
                        }
                      >
                        Sơ duyệt nội dung
                      </button>
                    )}
                    {i === 3 && p.reviewed && (
                      <small>Sơ duyệt · {p.reviewed}</small>
                    )}
                    {i < 4 &&
                      (i !== 3 || (p.reviewed && access("approve"))) && (
                        <button onClick={() => move(p.id, i + 1)}>
                          {i === 3 ? "Duyệt cho đăng" : stages[i + 1] + " →"}
                        </button>
                      )}
                    {i === 4 && (
                      <small>
                        {p.approved} duyệt ·{" "}
                        {p.day < 0
                          ? "Chờ xếp lịch"
                          : days[p.day] + " " + clock(p.hour * 60)}
                      </small>
                    )}
                  </article>
                ))}
            </Drop>
          );
        })}
      </div>
      {!waitingOnly && <Distribution />}
      <div className="vrow">
        {agents.map((a, j) => (
          <Drop
            key={a}
            kind="article"
            label={a}
            cls="vpanel"
            onDrop={(id) => ai(id, j)}
          >
            {a}
          </Drop>
        ))}
      </div>
      {post && (
        <aside className="vpanel vstack vdrawer">
          <Heading title="Chi tiết bài">
            <button onClick={() => set(undefined)}>Đóng</button>
          </Heading>
          <fieldset className="vstack" disabled={post.stage >= 3}>
            {(
              [
                ["title", "Tên bài"],
                ["author", "Người viết"],
                ["due", "Hạn"],
                ["cover", "Ảnh bìa trong kho"],
                ["alt", "Mô tả ảnh"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type={key === "due" ? "date" : "text"}
                  value={post[key]}
                  onChange={(e) => set({ ...post, [key]: e.target.value })}
                />
              </label>
            ))}
            <Select
              label="Chọn kênh"
              items={channels}
              value={post.channel}
              on={(channel) => set({ ...post, channel })}
            />
            <Select
              label="Chọn thương hiệu"
              items={Object.keys(brands)}
              value={post.brand}
              on={(brand) => set({ ...post, brand })}
            />
            <label>
              Số giờ
              <input
                type="number"
                min="1"
                max="16"
                value={post.hours}
                onChange={(e) => set({ ...post, hours: +e.target.value })}
              />
            </label>
            <label>
              Bản nháp
              <textarea
                value={post.draft}
                onChange={(e) => set({ ...post, draft: e.target.value })}
              />
            </label>
            <button
              disabled={!post.title.trim()}
              className="vprimary"
              onClick={async () => {
                if (
                  await save("write", "Sửa bài " + post.id, (x) => {
                    const idx = x.posts.findIndex((p) => p.id === post.id);
                    const entry = { ...post, creator: user };
                    if (idx < 0) x.posts.push(entry);
                    else x.posts[idx] = entry;
                  })
                )
                  set(undefined);
              }}
            >
              Lưu bài
            </button>
          </fieldset>
          {post.stage >= 3 && post.stage < 5 && (
            <button
              onClick={() => {
                move(post.id, post.stage - 1);
                set(undefined);
              }}
            >
              Trả về bước trước
            </button>
          )}
          <b>Nhật ký</b>
          {s.audit
            .filter(
              (x) =>
                x.what.includes("bài " + post.id + " ") ||
                x.what.endsWith("bài " + post.id),
            )
            .map((x, j) => (
              <small key={j}>
                {x.who} · {x.what}
              </small>
            ))}
        </aside>
      )}
    </>
  );
}
function Capacity({ hours }: { hours: number }) {
  return (
    <div>
      <small>{hours}/16 giờ</small>
      <progress
        style={{
          accentColor:
            hours > 16 ? "#c41230" : hours > 12.8 ? "#be5210" : "#1660c8",
        }}
        value={hours}
        max={16}
      />
      {hours > 16 && <mark>Quá tải tuần</mark>}
    </div>
  );
}
export function Planner() {
  const { s, save } = useStudio(),
    [mode, change] = useState(0),
    [preview, set] = useState<Post[]>(),
    [hour, at] = useState(8);
  const rows = preview ?? s.posts,
    by = (p: Post) => (mode === 0 ? p.assignee || p.author : p.channel);
  const load = (who: string, d: number) =>
    rows
      .filter((x) => by(x) === who && x.day === d)
      .reduce((n, p) => n + p.hours, 0);
  const card = (p: Post) => (
    <div key={p.id} className="vslot">
      <div className="vrow">
        {p.stage === 4 && !preview && (
          <Grip id={"slot:" + p.id} label={p.title} />
        )}
        {p.day >= 0 && clock(p.hour * 60)} · {p.hours}h
      </div>
      {p.title}
      <small>
        {p.brand} · {p.channel}
      </small>
    </div>
  );
  return (
    <>
      <Heading
        title="Lịch đăng và phân việc"
        sub="Tuần thử nghiệm · Giờ Việt Nam · Giờ đề xuất mặc định khi thiếu lịch sử 60 ngày"
      >
        <button className="vprimary" onClick={() => set(suggest(s))}>
          Xem trước xếp tự động
        </button>
      </Heading>
      <div className="vrow">
        <Tabs items={["Theo người", "Theo kênh"]} value={mode} on={change} />
        <label>
          Giờ thả{" "}
          <select value={hour} onChange={(e) => at(+e.target.value)}>
            {Array.from({ length: 24 }, (_, i) => (
              <option key={i} value={i}>
                {clock(i * 60)}
              </option>
            ))}
          </select>
        </label>
        {preview && (
          <>
            <button onClick={() => set(undefined)}>Hủy</button>
            <button
              onClick={async () => {
                if (
                  await save("plan", "Áp dụng lịch tuần", (x) => {
                    x.posts = preview;
                  })
                )
                  set(undefined);
              }}
            >
              Áp dụng lịch
            </button>
          </>
        )}
      </div>
      <Drop
        cls="vrow vpanel"
        kind="slot"
        label="Bỏ lịch"
        onDrop={(id) =>
          save("plan", "Bỏ lịch bài " + id, (x) => {
            const post = x.posts.find((p) => p.id === id);
            if (post?.stage === 4) post.day = -1;
          })
        }
      >
        <b>Bài đã duyệt chờ xếp</b>
        {rows.filter((p) => p.day === -1 && p.stage === 4).map(card)}
      </Drop>
      <div className="vscroll">
        <div className="vcalendar">
          <b>{mode ? "Kênh" : "Người"}</b>
          {days.map((d) => (
            <b key={d}>{d}</b>
          ))}
          {[
            ...new Set(
              mode === 0 ? rows.flatMap((p) => [by(p), p.author]) : channels,
            ),
          ].map((who) => (
            <div key={who} style={{ display: "contents" }}>
              <b>
                {who}
                {mode === 0 && (
                  <Capacity
                    hours={days.reduce((n, _, i) => n + load(who, i), 0)}
                  />
                )}
              </b>
              {days.map((day, d) => {
                const h = load(who, d);
                return (
                  <Drop
                    key={day}
                    cls="vcell"
                    label={who + " " + day}
                    kind="slot"
                    onDrop={(id) =>
                      save("plan", "Xếp lịch bài " + id, (x) => {
                        const p = x.posts.find((y) => y.id === id);
                        if (!p) return;
                        if (mode === 0) p.assignee = who;
                        else if (p.channel !== who)
                          throw Error(
                            "Kênh này chưa được duyệt. Trả bài về khâu soạn và duyệt lại trước khi đổi kênh.",
                          );
                        assignTime(x, id, d, hour);
                      })
                    }
                  >
                    <small>{h} giờ</small>
                    {rows.filter((p) => p.day === d && by(p) === who).map(card)}
                  </Drop>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <Distribution calendar />
    </>
  );
}
