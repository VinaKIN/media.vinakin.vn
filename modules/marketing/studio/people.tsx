import { useState } from "react";
import { useStudio, Heading, Drop, Grip, Select } from "./kit";
import { norm } from "../../../scripts/marketing-v10/ui/imports/logic";
import { members } from "../../../scripts/marketing-v10/suite";
const lanes = [
  "Mới nhận",
  "Đã gọi",
  "Hẹn khảo sát",
  "Đã báo giá",
  "Thành công",
  "Không thành công",
  "Chờ kiểm tra",
  "Đã bàn giao",
  "Sale đang theo dõi",
];
export function Pipeline() {
  const { s, rows, save, pick, go, notify } = useStudio(),
    [q, filter] = useState("");
  const list = rows.filter((x) =>
    [x.name, x.brand, x.owner, x.region].some((t) => norm(t).includes(norm(q))),
  );
  const pending = (x: (typeof rows)[number]) =>
    x.stage < 4 || !!x.rework || !!x.life?.territory;
  const lane = (x: (typeof rows)[number]) => {
    if (pending(x)) return x.stage === 0 && !x.rework ? lanes[0] : lanes[6];
    return (
      s.lanes[x.id]?.split(" · ")[0] ?? (x.stage === 4 ? lanes[7] : lanes[8])
    );
  };
  function move(id: string, stage: string) {
    const row = rows.find((x) => x.id === id);
    if (!row) return;
    if (pending(row) || !lanes.slice(0, 6).includes(stage)) {
      return notify(
        "Cần xác minh và bàn giao trước khi ghi tiến độ. Trạng thái bàn giao lấy từ hồ sơ.",
      );
    }
    const reason =
      stage === lanes[5] ? prompt("Lý do không thành công")?.trim() : "";
    void save("lead", "Theo dõi " + id + " · " + stage, (x) => {
      if (stage === lanes[5] && !reason)
        throw Error("Cần lý do khi đóng không thành công.");
      x.lanes[id] = stage + (reason ? " · " + reason : "");
    });
  }
  return (
    <>
      <Heading
        title="Theo dõi Lead"
        sub="Ghi chú tiến độ Marketing theo mã nhu cầu. Trạng thái bán hàng và doanh thu do Kinh doanh xác nhận."
      >
        <button onClick={() => go("routing")}>Phân luồng Q92 →</button>
      </Heading>
      <div className="vrow">
        <input
          value={q}
          onChange={(e) => filter(e.target.value)}
          placeholder="Tìm khách, vùng, Sale…"
        />
        <small>{list.length} nhu cầu · Từ 70 điểm được ưu tiên</small>
      </div>
      <div className="vboard vscroll">
        {lanes.map((label, i) => {
          const items = list.filter((x) => lane(x) === label);
          return (
            <Drop
              kind="lead"
              key={label}
              label={label}
              cls="vcol"
              onDrop={(id) => move(id, label)}
            >
              <h3>
                {label} · {items.length}
              </h3>
              {items.map((x) => (
                <div key={x.id} className="vpanel vstack">
                  <div className="vrow">
                    <Grip id={"lead:" + x.id} label={x.name} />
                    <small>{x.brand}</small>
                    {x.points >= 70 && <mark>Ưu tiên</mark>}
                  </div>
                  <button onClick={() => pick(x.id)}>{x.name}</button>
                  <small>
                    {x.region} · {x.owner || "Chờ phân công"} · {x.points} điểm
                  </small>
                  <small>{x.interest}</small>
                  {pending(x) && (
                    <small>
                      {x.rework
                        ? "Cần bổ sung"
                        : x.stage === 1
                          ? "Kiểm tra trùng"
                          : "Chưa bàn giao"}
                    </small>
                  )}
                  {i === 5 && (
                    <small>{s.lanes[x.id]?.slice(label.length + 3)}</small>
                  )}
                  <Select
                    label="Chuyển bước"
                    items={[...new Set([label, ...lanes.slice(0, 6)])]}
                    value={label}
                    on={(v) => move(x.id, v)}
                  />
                </div>
              ))}
            </Drop>
          );
        })}
      </div>
    </>
  );
}
export function Conversations() {
  const { s, rows, save, pick, go, focus, marketing } = useStudio(),
    [id, choose] = useState(focus ?? ""),
    [draft, edit] = useState("");
  const threads = rows.filter((x) =>
    ["Facebook", "Zalo OA", "Website"].includes(x.source),
  );
  const current = id ? threads.find((x) => x.id === id) : threads[0];
  if (!current)
    return (
      <button onClick={() => go("social-media")}>
        Chưa có hội thoại mẫu · Mở Hộp thư
      </button>
    );
  const assigned = s.assignments[current.id] || "Trực Marketing";
  const expired = current.day < 28 && current.source !== "Website";
  return (
    <>
      <Heading
        title="Phân công hội thoại"
        sub="Tình huống giả định theo Lead · Kiểm tra thời hạn thật trong Hộp thư"
      >
        <button onClick={() => go("social-media")}>Mở Hộp thư</button>
      </Heading>
      {!!marketing?.threads.length && (
        <section className="vpanel vstack">
          <b>Hộp thư · {marketing.threads.length} hội thoại</b>
          {marketing.threads.map((t) => (
            <button key={t.id} onClick={() => go("social-media", t.id)}>
              {t.name} · {t.source} · {t.lead || "Chưa tạo Lead"} ·{" "}
              {t.owner || "Chưa có người trực"}
            </button>
          ))}
        </section>
      )}
      <div className="vthree">
        <div className="vpanel vstack vlist">
          {threads.map((t) => (
            <div key={t.id} className="vrow">
              <Grip id={"thread:" + t.id} label={t.name} />
              <button
                aria-pressed={t === current}
                onClick={() => {
                  choose(t.id);
                  edit("");
                }}
              >
                {t.name} · {t.source}
              </button>
              {t.late && <mark>Quá hạn</mark>}
            </div>
          ))}
        </div>
        <div className="vpanel vstack">
          <h3>
            {current.name} · {current.source}
          </h3>
          <small>Phụ trách hội thoại · {assigned}</small>
          <div className="vslot">
            {current.interest || "Cần tư vấn"} · {current.brand}
          </div>
          {s.responses[current.id]?.map((r, i) => (
            <div className="vpanel" key={i}>
              {r}
            </div>
          ))}
          {expired ? (
            <mark>Đã hết khung trả lời thử của kênh.</mark>
          ) : (
            <>
              <textarea
                value={draft}
                placeholder="Soạn câu trả lời…"
                onChange={(e) => edit(e.target.value)}
              />
              <div className="vrow">
                <button
                  onClick={() =>
                    edit(
                      "Chào " +
                        current.name +
                        ", anh/chị cần tư vấn " +
                        current.brand +
                        " cho công trình tại " +
                        (current.region || "khu vực nào") +
                        " ạ?",
                    )
                  }
                >
                  A3 · Gợi ý mẫu
                </button>
                <button
                  className="vprimary"
                  disabled={!draft.trim()}
                  onClick={async () => {
                    if (
                      await save(
                        "inbox",
                        "Ghi phản hồi thử " + current.id,
                        (x) => {
                          (x.responses[current.id] ??= []).push(draft);
                        },
                        false,
                      )
                    )
                      edit("");
                  }}
                >
                  Ghi phản hồi thử
                </button>
              </div>
            </>
          )}
        </div>
        <div className="vpanel vstack">
          <button onClick={() => pick(current.id)}>
            Hồ sơ · {current.name}
          </button>
          <small>
            {current.region} · Sale {current.owner || "chưa giao"}
          </small>
          <h3>Nhận hội thoại</h3>
          {["Trực Marketing", "Huy", "Marketing"].map((person) => (
            <Drop
              key={person}
              label={person}
              kind="thread"
              onDrop={(key) =>
                save("inbox", "Phân công " + key, (x) => {
                  x.assignments[key] = person;
                })
              }
            >
              <button
                aria-pressed={person === assigned}
                onClick={() =>
                  save("inbox", "Giao hội thoại " + current.id, (x) => {
                    x.assignments[current.id] = person;
                  })
                }
              >
                {person}
              </button>
            </Drop>
          ))}
        </div>
      </div>
    </>
  );
}
export function Segments() {
  const { s, rows, save, notify, go, marketing, unsubscribe } = useStudio(),
    [checked, set] = useState<string[]>([]),
    [move, toggle] = useState(false),
    [q, filter] = useState(""),
    [score, min] = useState(0);
  const contacts = [
    ...new Map(
      rows
        .filter(
          (x) =>
            [x.name, x.region, x.brand, x.source, x.interest].some((t) =>
              norm(t).includes(norm(q)),
            ) && x.points >= score,
        )
        .map((x) => [x.contactId, x]),
    ).values(),
  ];
  const visible = new Set(contacts.map((x) => x.contactId));
  const selected = checked.filter((id) => visible.has(id));
  function add(group: string, id?: string) {
    if (id && !visible.has(id)) return;
    const keys = id && !selected.includes(id) ? [id] : selected;
    if (!keys.length) return notify("Chọn liên hệ trước khi thêm nhóm.");
    void save(
      "segments",
      "Thêm " + keys.length + " liên hệ vào " + group,
      (x) => {
        if (move)
          for (const key of Object.keys(x.groups))
            x.groups[key] = x.groups[key].filter((i) => !keys.includes(i));
        x.groups[group] = [...new Set([...x.groups[group], ...keys])];
      },
    );
  }
  return (
    <>
      <Heading
        title="Phân nhóm liên hệ"
        sub="Chọn nhiều liên hệ và kéo vào nhóm hoặc bấm tên nhóm."
      >
        <button onClick={() => go("contact")}>Liên hệ và nhập tệp</button>
      </Heading>
      <div className="vrow">
        <input
          placeholder="Vùng, thương hiệu, kênh…"
          value={q}
          onChange={(e) => filter(e.target.value)}
        />
        <label>
          Điểm tối thiểu
          <input
            type="number"
            value={score}
            onChange={(e) => min(+e.target.value)}
          />
        </label>
        <button onClick={() => set(contacts.map((x) => x.contactId))}>
          Chọn {contacts.length}
        </button>
        <button onClick={() => set([])}>Bỏ chọn</button>
      </div>
      <div className="vsplit">
        <div className="vpanel vlist">
          {contacts.map((x) => (
            <div className="vline" key={x.contactId}>
              <Grip label={x.name} id={"contact:" + x.contactId} />
              <input
                type="checkbox"
                aria-label={x.name}
                checked={selected.includes(x.contactId)}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? [...selected, x.contactId]
                      : selected.filter((id) => id !== x.contactId),
                  )
                }
              />
              <b>{x.name}</b>
              <small>
                {x.brand} · {x.region} · {x.points} điểm
              </small>
              <small>
                {Object.keys(s.groups)
                  .filter((k) => s.groups[k].includes(x.contactId))
                  .join(", ")}
              </small>
              {(marketing?.grants[x.contactId]?.Email === false || (s.unsub.includes(x.contactId) && !marketing?.grants[x.contactId]?.Email)) ? (
                <mark>Đã hủy trong bản thử</mark>
              ) : (
                <button
                  onClick={async () => {
                    if (!await unsubscribe(x.id)) {
                      notify("Chưa hủy nhận Email. Kiểm tra lại quyền và tải lại dữ liệu.");
                      return;
                    }
                    // Ghi quyền tại Marketing trước. Giữ bản sao cho lịch Studio cũ.
                    const mirrored = await save("segments", "Hủy nhận thử", (next) => {
                      if (!next.unsub.includes(x.contactId)) next.unsub.push(x.contactId);
                    }, false);
                    if (!mirrored) notify("Đã chặn Email ở Marketing. Tải lại bản lưu Studio.");
                  }}
                >
                  Hủy nhận thử
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="vpanel vstack">
          <b>{selected.length} đã chọn</b>
          <label>
            <input
              type="checkbox"
              checked={move}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            Chuyển khỏi nhóm cũ
          </label>
          {marketing?.groups.map((g) => (
            <small key={g.id}>
              Nhóm khách · {g.name} · {members(rows, g).length}
            </small>
          ))}
          {Object.entries(s.groups).map(([name, ids]) => (
            <Drop
              key={name}
              kind="contact"
              label={name}
              onDrop={(id) => add(name, id)}
            >
              <button onClick={() => add(name)}>
                {name} · {ids.length}
              </button>
            </Drop>
          ))}
          <button
            onClick={() => {
              const name = prompt("Tên nhóm")?.trim();
              if (name && !Object.hasOwn(s.groups, name))
                void save("segments", "Tạo nhóm", (x) => {
                  if (
                    !/^[\p{L}\d .-]+$/u.test(name) ||
                    name in Object.prototype
                  )
                    throw Error("Tên nhóm không hợp lệ.");
                  x.groups[name] = [];
                });
            }}
          >
            + Tạo nhóm
          </button>
        </div>
      </div>
    </>
  );
}
