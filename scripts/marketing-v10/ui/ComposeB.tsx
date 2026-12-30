import { useState } from "react";
import type { BProps } from "./ToolsB";
import { composeVariants, mediaChannels, validSource } from "../suite";
import { localMoment } from "../operations";

export function ComposeB({ ctx, route, goto }: BProps) {
  const { m, cid, now, seat, act } = ctx;
  const campaign = m.campaigns.find((c) => c.id === cid)!;
  const [article, choose] = useState(""),
    [title, edit] = useState(""),
    [day, plan] = useState(28);
  const [minutes, set] = useState(60),
    [status, filter] = useState("Tất cả"),
    [text, query] = useState("");
  const [confirmed, tick] = useState<string>("");
  const library =
    m.desk?.library.filter(
      (a) =>
        a.public &&
        a.brand === campaign.brand &&
        a.status === "Đã duyệt" &&
        a.expires > now,
    ) ?? [];
  const src = library.find((a) => a.id === article) ?? library[0];
  const sets = m.bundles?.filter((b) => b.campaign === cid) ?? [];
  const posts = m.posts.filter((p) => p.campaign === cid);
  const ready = posts.filter(
    (p) =>
      ["Đã duyệt", "Đã lên lịch", "Đã đăng thử"].includes(p.status) &&
      validSource(m, p.id, now) &&
      (!sets.some((s) => s.ids.includes(p.id)) || p.channel === "Nhóm Zalo"),
  );
  const log =
    m.postedByHand?.filter((x) => posts.some((p) => p.id === x.post)) ?? [];
  const channel = route === "publish/groups" ? "Nhóm Zalo" : "Zalo của Sale";
  if (route === "ai-write")
    return (
      <div className="bgrid">
        <section className="bpanel">
          <h2>Một đề bài, bảy kênh</h2>
          <p>
            Soạn nháp bằng mẫu từ tài liệu đã duyệt. AI trực tuyến đang tắt.
          </p>
          <label>
            Chủ đề
            <input
              maxLength={120}
              value={title}
              onChange={(e) => edit(e.target.value)}
              placeholder={"Khám phá bộ mẫu " + campaign.brand}
            />
          </label>
          <label>
            Ngày dự kiến trong tháng
            <select value={day} onChange={(e) => plan(+e.target.value)}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label>
            Tài liệu công khai · {campaign.brand}
            <select
              disabled={!src}
              value={src?.id ?? ""}
              onChange={(e) => choose(e.target.value)}
            >
              {!src && <option>Chưa có tài liệu hợp lệ</option>}
              {library.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.question}
                </option>
              ))}
            </select>
          </label>
          {src ? (
            <article>
              <b>
                {src.source} · v{src.version}
              </b>
              <p>{src.answer}</p>
              <small>Hết hạn {localMoment(src.expires)}</small>
            </article>
          ) : (
            <p className="bwarn">
              Cần tài liệu công khai đã duyệt, còn hạn và cùng thương hiệu. Vào
              Tri thức AI để soạn và trình duyệt.
            </p>
          )}
          <div className="bfilters">
            <button onClick={() => goto("knowledge")}>Tri thức AI</button>
            <button onClick={() => goto("ai-plan")}>Kế hoạch tháng</button>
          </div>
          {seat === "Marketing" ? (
            <button
              className="bmain"
              disabled={!src || !title.trim()}
              onClick={async () => {
                if (
                  src &&
                  (await act({
                    kind: "bundle",
                    title,
                    campaign: cid,
                    article: src.id,
                    day,
                  }))
                )
                  goto("publish");
              }}
            >
              Trình duyệt 7 bản
            </button>
          ) : (
            <button className="bmain" onClick={() => goto("publish")}>
              Xem nội dung cần duyệt
            </button>
          )}
          <small>
            Marketing trình, Giám đốc duyệt. Ngày dự kiến giúp sắp xếp ý tưởng,
            lịch chạy đặt riêng khi duyệt.
          </small>
        </section>
        <section className="bpanel">
          <h2>Xem trước theo kênh</h2>
          {composeVariants(
            title.trim() || campaign.name,
            src?.answer ?? "[Trích dẫn từ tài liệu được duyệt]",
          ).map((x) => (
            <article key={x.channel}>
              <b>{x.channel}</b>
              <p>{x.body}</p>
            </article>
          ))}
        </section>
      </div>
    );
  if (route === "ai-plan")
    return (
      <section className="bpanel">
        <div className="bline">
          <h2>Kế hoạch tháng · {sets.length} chủ đề</h2>
          <button className="bmain" onClick={() => goto("ai-write")}>
            Soạn chủ đề
          </button>
        </div>
        <p>
          Bấm một ngày để xem nhóm bài đã trình. Lịch chạy thử xem ở Lịch đăng.
        </p>
        <div className="bmonth">
          {Array.from({ length: 31 }, (_, i) => {
            const n = sets.filter((x) => x.day === i + 1);
            return (
              <button
                key={i}
                onClick={() => plan(i + 1)}
                aria-pressed={day === i + 1}
              >
                {i + 1}
                <small>{n.length ? n.length + " chủ đề" : "—"}</small>
              </button>
            );
          })}
        </div>
        {sets
          .filter((s) => s.day === day)
          .map((b) => (
            <button key={b.id} onClick={() => goto("publish")}>
              {b.title} · {b.ids.length} bản
            </button>
          ))}
        {!sets.some((s) => s.day === day) && (
          <small>Ngày {day} chưa có chủ đề.</small>
        )}
      </section>
    );
  if (route === "publish/groups" || route === "publish/sales-zalo")
    return (
      <section className="bpanel">
        <h2>{channel} · xác nhận thủ công</h2>
        <p>
          Chọn bản đã duyệt và sao chép. Người phụ trách tự đăng trong Zalo. Chỉ
          ghi nhận tại đây sau khi tự kiểm tra.
        </p>
        {!ready.length && <p>Chưa có bài đã duyệt.</p>}
        {ready.map((p) => (
          <article key={p.id}>
            <b>
              {p.title} · {p.channel}
            </b>
            <p>{p.body}</p>
            {log.some((l) => l.post === p.id && l.channel === channel) ? (
              <small>Đã ghi nhận thao tác thủ công</small>
            ) : confirmed === p.id ? (
              <div className="bfilters">
                <button onClick={() => tick("")}>Hủy</button>
                <button
                  className="bmain"
                  onClick={async () => {
                    if (
                      await act({
                        kind: "manualPost",
                        id: p.id,
                        channel,
                        campaign: cid,
                      })
                    )
                      tick("");
                  }}
                >
                  Xác nhận đã tự đăng
                </button>
              </div>
            ) : (
              <div className="bfilters">
                <button onClick={() => tick(p.id)}>Ghi nhận đã đăng</button>
              </div>
            )}
          </article>
        ))}
      </section>
    );
  if (route === "publish/log")
    return (
      <section className="bpanel">
        <h2>Nhật ký phân phối</h2>
        {log.map((l) => (
          <article key={l.post + l.channel}>
            {localMoment(l.at)} · {l.channel} · {l.actor} xác nhận thủ công ·{" "}
            {posts.find((p) => p.id === l.post)?.title}
          </article>
        ))}
        {posts
          .filter((p) => p.due > 0)
          .map((p) => (
            <article key={p.id}>
              {p.title} · {p.channel} · {p.status}
              {p.status !== "Đã duyệt" && " · " + localMoment(p.due)}
            </article>
          ))}
        <small>Không có xác nhận giao từ nhà cung cấp.</small>
      </section>
    );
  const visible = posts.filter(
    (p) =>
      (status === "Tất cả" || status === p.status) &&
      [p.title, p.channel]
        .join(" ")
        .toLowerCase()
        .includes(text.trim().toLowerCase()),
  );
  return (
    <>
      <section className="bpanel">
        <div className="bline">
          <h2>Phân phối theo chiến dịch</h2>
          <button onClick={() => goto("studio")}>Sửa và duyệt từng bài</button>
        </div>
        <div className="bfilters">
          {[
            "Tất cả",
            "Chờ duyệt",
            "Đã duyệt",
            "Đã lên lịch",
            "Đã đăng thử",
            "Bản nháp",
          ].map((s) => (
            <button
              key={s}
              aria-pressed={status === s}
              onClick={() => filter(s)}
            >
              {s} ·{" "}
              {s === "Tất cả"
                ? posts.length
                : posts.filter((p) => p.status === s).length}
            </button>
          ))}
        </div>
        <div className="bline">
          <input
            value={text}
            aria-label="Tìm bài và kênh"
            onChange={(e) => query(e.target.value)}
            placeholder="Tìm bài hoặc kênh…"
          />
          <label>
            Chạy sau (phút)
            <input
              type="number"
              value={minutes}
              min={1}
              max={10080}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        </div>
        {sets.map((s) => (
          <article key={s.id}>
            <div className="bline">
              <b>
                {s.title} · ngày {s.day}
              </b>
              {seat === "Giám đốc" &&
                s.ids.every((id) =>
                  posts.some((p) => p.id === id && p.status === "Chờ duyệt"),
                ) && (
                  <button
                    className="bmain"
                    disabled={
                      !Number.isInteger(minutes) ||
                      minutes < 1 ||
                      minutes > 10080
                    }
                    onClick={() =>
                      act({
                        kind: "approveSet",
                        campaign: cid,
                        ids: s.ids,
                        minutes,
                      })
                    }
                  >
                    Duyệt 7 bản và lên lịch 4 kênh
                  </button>
                )}
            </div>
            <details>
              <summary>Rà nội dung và nguồn</summary>
              <p>
                {library.find((a) => a.id === s.article)?.source ??
                  "Nguồn không còn hiệu lực"}
              </p>
              {s.ids.map((id) => {
                const p = posts.find((x) => x.id === id);
                return (
                  p && (
                    <p key={id}>
                      <b>{p.channel}</b> · {p.body}
                    </p>
                  )
                );
              })}
            </details>
          </article>
        ))}
        <small>
          Facebook, Zalo OA, TikTok và Website chạy thử theo giờ. Nhóm Zalo cần
          xác nhận tay. Email và SMS cần chọn người nhận có đồng ý trong từng
          kênh.
        </small>
        <div className="bfilters">
          <button onClick={() => goto("ai-write")}>Soạn mới</button>
          <button onClick={() => goto("calendar")}>Mở lịch đăng</button>
        </div>
      </section>
      <section className="bpanel">
        <h2>Bài theo kênh · {visible.length}</h2>
        {!visible.length && <p>Chưa có bài phù hợp.</p>}
        {visible.map((p) => (
          <article key={p.id}>
            <div className="bline">
              <strong>{p.title}</strong>
              <b>
                {p.channel} · {p.status}
              </b>
            </div>
            <details>
              <summary>Xem nội dung</summary>
              <p>{p.body}</p>
              {p.reason && <p>{p.reason}</p>}
            </details>
            {p.due > 0 && p.status === "Đã lên lịch" && (
              <small>{localMoment(p.due)}</small>
            )}
            {p.status === "Đã duyệt" &&
              mediaChannels.slice(0, 4).includes(p.channel) && (
                <button
                  disabled={minutes < 1 || minutes > 10080}
                  onClick={() =>
                    act({
                      kind: "publish",
                      id: p.id,
                      action: "Lên lịch",
                      reason: "",
                      minutes,
                    })
                  }
                >
                  Lên lịch thử
                </button>
              )}
          </article>
        ))}
      </section>
    </>
  );
}
