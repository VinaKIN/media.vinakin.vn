import { useState } from "react";
import { Editor, Formatted } from "./Editor";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import {
  type Job,
  active,
  byStep,
  createTask,
  deadline,
  display,
  input,
  must,
  validate,
  possible,
  assign,
  modes,
  applicable,
} from "./logic/board";
import {
  type Popup,
  useDesk,
  Menu,
  jobMenu,
  Frame,
  time,
  iso,
  remaining,
  Person,
  Face,
} from "./ui";
import { Checks, Files, Fields, Transfer } from "./Inputs";

const names: Record<string, string> = {
  new: "Tạo nhiệm vụ",
  edit: "Chỉnh sửa thông tin chung",
  duplicate: "Nhân bản nhiệm vụ",
  assign: "Giao lại cho người khác",
  watch: "Người theo dõi",
  due: "Chỉnh sửa thời hạn",
  archive: "Lưu trữ nhiệm vụ",
  delete: "Xóa nhiệm vụ",
  todoAdd: "Thêm công việc",
  link: "Thêm liên kết",
  upload: "Quản lý tài liệu",
  values: "Chỉnh sửa dữ liệu tùy chỉnh",
  send: "Chuyển tiếp đến quy trình khác",
  sent: "Lịch sử chuyển tiếp",
  restore: "Khôi phục nhiệm vụ",
};
export function TaskDialog({ popup }: { popup: Popup }) {
  const { flow, book, jobs, user, save, go, close, now } = useDesk();
  const { type, id, ids } = popup,
    prev = jobs.find((j) => j.id === id),
    fresh = !prev || type === "duplicate",
    initial = fresh || prev?.draft;
  const [job, set] = useState<Job>(() => {
    if (prev && !fresh) return structuredClone(prev);
    const j = createTask(
      flow,
      prev ? prev.title + " (bản sao)" : "",
      user,
      now,
      prev?.data || {},
    );
    if (prev)
      Object.assign(j, {
        note: prev.note,
        tag: prev.tag,
        lines: prev.lines,
        files: prev.files,
      });
    return j;
  });
  const [text, change] = useState(""),
    [who, choose] = useState(user),
    [random] = useState(() => Math.random());
  const update = (p: Partial<Job>) => set({ ...job, ...p });
  const first = flow.stages[0],
    s = byStep(flow, job.stage);
  const edit = ["new", "edit", "duplicate"].includes(type);
  const fields = initial
    ? input(flow, first.id)
    : flow.fields.filter(
        (x) =>
          !x.step ||
          x.step === job.stage ||
          x.id in job.data ||
          x.id in job.files,
      );
  if (["next", "back", "fail", "move"].includes(type))
    return (
      <Transfer
        type={type}
        ids={type === "move" ? [id!] : ids || [id!]}
        target={type === "move" ? ids?.[0] : undefined}
      />
    );
  if (type === "printJob")
    return (
      <Frame
        title="In nhiệm vụ"
        onSave={() => {
          close();
          setTimeout(() => window.print(), 100);
        }}
        submit="In"
      >
        <p>
          {job.id} · {job.title}
        </p>
        <p>In nội dung phiếu theo bố cục trình duyệt.</p>
        <Files items={flow.templates} />
      </Frame>
    );
  if (type === "sent")
    return (
      <Frame title={names[type]}>
        <p>{job.origin || "Nhiệm vụ gốc"}</p>
        {job.log
          .filter((l) => l.what.startsWith("Chuyển tiếp"))
          .map((l, i) => (
            <p key={i}>
              {time(l.at)} · {l.what}
            </p>
          ))}
      </Frame>
    );
  const destination = book.flows.filter(
    (f) => !f.removed && !f.closed && flow.forward.includes(f.id),
  );
  const submit = (draft = false) => {
    const t = Date.now();
    save(
      draft ? "Đã lưu nháp" : names[type] + " · " + job.id,
      (f, b) => {
        must(!f.closed, "Quy trình đã đóng");
        const j = fresh
          ? createTask(f, job.title.trim(), user, t, job.data, draft)
          : f.tasks.find((v) => v.id === id)!;
        const mark = {
          by: user,
          at: t,
          what: draft ? "Lưu nháp" : names[type],
        };
        if (edit || type === "values") {
          must(job.title.trim(), "Nhập tên nhiệm vụ");
          Object.assign(j, {
            title: job.title.trim(),
            note: job.note,
            watch: job.watch,
            files: job.files,
            tag: job.tag,
            data: job.data,
            lines: job.lines,
          });
          if (initial) {
            j.draft = draft;
            j.first = j.owner =
              first.mode === modes[0]
                ? job.owner
                : assign(f, job, first, job.owner, random);
            if (!draft) {
              must(
                first.mode !== modes[0] || first.team.includes(j.owner),
                "Người nhận phải thuộc giai đoạn đầu",
              );
              j.entered = t;
              j.due = deadline(t, first.hours, first.skipSun);
              j.todo = first.defaults.map((title) => ({
                title,
                done: false,
                by: j.owner,
              }));
            }
          }
          if (!draft) validate(f, j, j.stage, "", fields);
          if (fresh) f.tasks.push(j);
        } else if (type === "watch") j.watch = job.watch;
        else if (type === "due") {
          must(
            j.end !== job.end || j.due !== job.due,
            "Chưa thay đổi thời hạn",
          );
          must(job.due > 0, "Chọn hạn giai đoạn");
          j.due = job.due;
          j.end = job.end;
        } else if (type === "assign") {
          must(s.team.includes(job.owner), "Chọn thành viên của giai đoạn");
          j.owner = job.owner;
          mark.what += " · " + display(j.owner);
        } else if (type === "todoAdd") {
          must(text.trim() && who >= 0, "Nhập công việc và người thực hiện");
          j.todo.push({ title: text.trim(), by: who, done: false });
          mark.what += " · " + text.trim();
        } else if (type === "link") {
          must(
            /^https?:\/\/\S+$/i.test(text),
            "Chỉ nhận đường dẫn http hoặc https",
          );
          j.links.push(new URL(text).href);
        } else if (type === "upload") j.files = job.files;
        else if (type === "delete") {
          must(text === j.id, "Nhập đúng mã để xác nhận");
          j.removed = true;
        } else if (type === "archive" || type === "restore")
          j.archived = type === "archive";
        else if (type === "send") {
          const dest = b.flows.find(
            (v) => v.id === text && destination.some((d) => d.id === v.id),
          );
          must(dest, "Chọn quy trình đích trong Cài đặt chuyển tiếp");
          must(
            !dest.tasks.some((v) => !v.removed && v.origin === j.id),
            "Đã chuyển tiếp đến quy trình này",
          );
          const next = createTask(
            dest,
            j.title,
            user,
            t,
            Object.fromEntries(
              dest.fields
                .filter((x) =>
                  f.fields.some((y) => x.id === y.id && x.type === y.type),
                )
                .map((x) => [x.id, j.data[x.id] || ""]),
            ),
            true,
          );
          next.origin = j.id;
          next.note = j.note;
          next.lines = j.lines;
          dest.tasks.push(next);
          mark.what += " · " + dest.name + " · " + next.id + " (nháp)";
        } else throw Error("Thao tác không hợp lệ");
        j.modified = t;
        if (!fresh) j.log.unshift(mark);
      },
      () => {
        if (draft) go({ job: "", pane: "draft", term: "" });
        else if (["archive", "delete", "restore"].includes(type))
          go({ job: "" });
        else if (initial) go({ job: job.id, pane: "board", term: "" });
      },
    );
  };
  const date = (key: "due" | "end", label: string) => (
    <label>
      {label}
      <input
        type="datetime-local"
        value={job[key] ? iso(job[key]!) : ""}
        onChange={(e) =>
          update({
            [key]: e.target.value
              ? Date.parse(e.target.value + ":00+07:00")
              : 0,
          })
        }
      />
    </label>
  );
  return (
    <Frame
      title={names[type]}
      large={edit || type === "values"}
      onSave={() => submit()}
      submit={initial ? "Tạo nhiệm vụ" : type === "delete" ? "Xóa" : "Xác nhận"}
      extra={
        initial && (
          <button type="button" onClick={() => submit(true)}>
            Lưu nháp
          </button>
        )
      }
    >
      {edit && (
        <>
          <label>
            Tên nhiệm vụ *
            <input
              autoFocus
              value={job.title}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <div className="bp-form">
            <label>
              Nhãn
              <select
                value={job.tag}
                onChange={(e) => update({ tag: e.target.value })}
              >
                <option value="">Không có nhãn</option>
                {flow.labels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            {initial && (
              <label>
                Giao cho · {first.mode}
                {first.mode === modes[0] ? (
                  <Person
                    ids={first.team}
                    value={job.owner}
                    set={(owner) => update({ owner })}
                  />
                ) : (
                  <strong>
                    {display(assign(flow, job, first, job.owner, random))}
                  </strong>
                )}
              </label>
            )}
          </div>
        </>
      )}
      {(edit || type === "values") && (
        <>
          <h3>Dữ liệu tùy chỉnh · {s.name}</h3>
          <Fields job={job} set={set} fields={fields} />
          <label>
            Dòng sản phẩm
            <textarea
              value={job.lines.join("\n")}
              onChange={(e) => update({ lines: e.target.value.split("\n") })}
            />
          </label>
        </>
      )}
      {edit && (
        <>
          <h3>Mô tả</h3>
          <Editor
            title="Mô tả"
            value={job.note}
            set={(note) => update({ note })}
          />
        </>
      )}
      {(edit || type === "watch") && (
        <>
          <h3>Người theo dõi</h3>
          <Checks ids={job.watch} set={(watch) => update({ watch })} />
        </>
      )}
      {(edit || type === "upload") && (
        <>
          <h3>Tài liệu đính kèm · Tối đa 10 tệp</h3>
          <Files
            items={job.files.extra || []}
            set={(a) => update({ files: { ...job.files, extra: a } })}
          />
        </>
      )}
      {type === "assign" && (
        <Person
          value={job.owner}
          ids={s.team}
          set={(owner) => update({ owner })}
        />
      )}
      {type === "due" && (
        <>
          {date("due", "Hạn giai đoạn")}
          {date("end", "Hạn nhiệm vụ")}
          <p>Giờ Việt Nam</p>
        </>
      )}
      {type === "todoAdd" && <Person value={who} set={choose} />}
      {["todoAdd", "link", "delete"].includes(type) && (
        <label>
          {type === "delete"
            ? "Nhập " + job.id + " để xóa khỏi sổ thử"
            : type === "link"
              ? "Đường dẫn"
              : "Tên công việc"}
          <input value={text} onChange={(e) => change(e.target.value)} />
        </label>
      )}
      {["archive", "restore"].includes(type) && (
        <p>
          {job.id} · {job.title}
        </p>
      )}
      {type === "send" && (
        <>
          <p>
            Tạo nháp có liên kết tại đích. Giữ nguyên phiếu nguồn, không sao
            chép tài liệu.
          </p>
          <select value={text} onChange={(e) => change(e.target.value)}>
            <option value="">Chọn quy trình đích</option>
            {destination.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          {!destination.length && (
            <p>
              Thêm điểm đến ở Chỉnh sửa nâng cao → Cài đặt chuyển tiếp quy
              trình.
            </p>
          )}
        </>
      )}
    </Frame>
  );
}
export function Detail({ job: j }: { job: Job }) {
  const { flow, user, manager, now, go, save, open, notice, busy } = useDesk();
  const [msg, set] = useState(""),
    [all, expand] = useState(false),
    [limit, more] = useState(6);
  const can = manager && !flow.closed && !j.archived,
    work = can && active(j),
    s = byStep(flow, j.stage);
  const before = possible(flow, j).some(
    (v) => flow.stages.indexOf(v) < flow.stages.indexOf(s),
  );
  const commands = jobMenu.filter(
    ([k]) =>
      ["newtab", "clipboard", "print", "hookLog"].includes(k) ||
      (can &&
        (!["next", "back", "fail", "due", "assign"].includes(k) || work) &&
        (k !== "back" || before)),
  );
  function pick(k: string) {
    if (k === "newtab") window.open(location.href, "_blank", "noopener");
    else if (k === "clipboard")
      navigator.clipboard
        .writeText(location.href)
        .then(() => notice("Đã sao chép"))
        .catch(() => notice("Không thể sao chép"));
    else open(k, j.id);
  }
  function write(what: string, fn: (t: Job) => void, after?: () => void) {
    const at = Date.now();
    save(
      what,
      (f) => {
        const t = f.tasks.find((v) => v.id === j.id)!;
        fn(t);
        t.modified = at;
        t.log.unshift({ at, by: user, what });
      },
      after,
    );
  }
  return (
    <div className="bp-page bp-detail">
      <div className="bp-line">
        <button onClick={() => go({ job: "" })}>
          <ArrowLeft size={16} />
          Quay lại
        </button>
        <strong>
          {j.id} · {s.name}
        </strong>
        {work && (
          <>
            <button className="primary" onClick={() => pick("next")}>
              Chuyển bước <ArrowRight size={16} />
            </button>
            <button className="danger" onClick={() => pick("fail")}>
              Đánh dấu thất bại
            </button>
          </>
        )}
        {manager && j.archived && !flow.closed && (
          <button onClick={() => pick("restore")}>Khôi phục</button>
        )}
        <Menu items={commands} onPick={pick} label="Thao tác nhiệm vụ" />
      </div>
      <div className="bp-split">
        <section>
          <h2>{j.title}</h2>
          <p>
            <Face id={j.owner} /> {display(j.owner)} · {remaining(j.due, now)}
          </p>
          {s.how && <blockquote>{s.how}</blockquote>}
          {j.reason && <p className="danger">{j.reason}</p>}
          <h3>
            Mô tả {can && <button onClick={() => pick("edit")}>Sửa</button>}
          </h3>
          <p>
            <Formatted value={j.note || "Chưa có mô tả"} />
          </p>
          <h3>Dữ liệu tùy chỉnh</h3>
          <dl>
            {flow.fields
              .filter(
                (x) =>
                  applicable(x, j.data) &&
                  (all || j.data[x.id] || j.files[x.id]?.length),
              )
              .map((x) => (
                <div key={x.id}>
                  <dt>{x.name}</dt>
                  <dd>
                    {x.type === "Trình soạn thảo" ? (
                      <Formatted value={j.data[x.id] || ""} />
                    ) : (
                      j.data[x.id] || (!j.files[x.id]?.length ? "—" : "")
                    )}
                    <Files items={j.files[x.id] || []} />
                  </dd>
                </div>
              ))}
          </dl>
          <button onClick={() => expand(!all)}>
            {all ? "Thu gọn" : "Xem tất cả các trường"}
          </button>
          {j.lines.length > 0 && (
            <ol>
              {j.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ol>
          )}
          <h3>
            Công việc · {j.todo.filter((c) => c.done).length}/{j.todo.length}
          </h3>
          {j.todo.map((c, i) => (
            <label className="bp-row" key={i}>
              <input
                type="checkbox"
                disabled={!work || busy}
                checked={c.done}
                onChange={() =>
                  write(
                    (c.done ? "Mở lại" : "Hoàn thành") + " · " + c.title,
                    (t) => {
                      t.todo[i].done = !c.done;
                    },
                  )
                }
              />
              {c.title}
              <small>{display(c.by)}</small>
            </label>
          ))}
          {work && (
            <button onClick={() => pick("todoAdd")}>
              <Plus size={14} />
              Thêm công việc
            </button>
          )}
          <h3>Liên kết & tài liệu</h3>
          {j.links.map((l, i) => (
            <p key={i}>
              <a href={l} target="_blank" rel="noreferrer">
                {l}
              </a>
            </p>
          ))}
          <Files items={j.files.extra || []} />
          {can && (
            <div className="bp-line">
              <button onClick={() => pick("link")}>Thêm liên kết</button>
              <button onClick={() => pick("upload")}>Thêm tài liệu</button>
            </div>
          )}
          <h3>Thảo luận</h3>
          {can && (
            <div className="bp-line">
              <textarea
                placeholder="Viết bình luận"
                value={msg}
                onChange={(e) => set(e.target.value)}
              />
              <button
                disabled={!msg.trim() || busy}
                onClick={() =>
                  write(
                    "Đã bình luận",
                    (t) =>
                      t.comments.unshift({
                        by: user,
                        at: Date.now(),
                        what: msg.trim(),
                      }),
                    () => set(""),
                  )
                }
              >
                Gửi
              </button>
            </div>
          )}
          {j.comments.slice(0, limit).map((m, i) => (
            <p key={i}>
              <b>
                {display(m.by)} · {time(m.at)}
              </b>{" "}
              {m.what}
            </p>
          ))}
          {limit < j.comments.length && (
            <button onClick={() => more(limit + 6)}>Tải thêm thảo luận</button>
          )}
        </section>
        <section>
          <h2>Thông tin nhiệm vụ</h2>
          <p>
            Tạo bởi {display(j.by)} · {time(j.created)}
          </p>
          <p>Hạn nhiệm vụ · {time(j.end || 0)}</p>
          <p>Hạn giai đoạn · {time(j.due)}</p>
          <p>Thời lượng chuẩn · {s.hours} giờ</p>
          <p>
            Đã dùng ·{" "}
            {Math.max(
              0,
              ((active(j) ? now : j.modified) - j.entered) / 3600000,
            ).toFixed(1)}{" "}
            giờ
          </p>
          {j.origin && <p>Phiếu nguồn · {j.origin}</p>}
          <h3>Người theo dõi</h3>
          <p>{j.watch.map(display).join(", ") || "Chưa có"}</p>
          {active(j) && (
            <p>
              Bước kế tiếp · {flow.stages[flow.stages.indexOf(s) + 1]?.name}
            </p>
          )}
          <h3>Tiến trình</h3>
          {flow.stages.map((t) => (
            <div
              className={"bp-row " + (s.id === t.id ? "chosen" : "")}
              key={t.id}
            >
              {t.name}
              {s.id === t.id
                ? " •"
                : j.log.some((l) => l.from === t.id)
                  ? " ✓"
                  : ""}
            </div>
          ))}
          <h3>Lịch sử hoạt động</h3>
          {j.log
            .slice()
            .sort((a, b) => b.at - a.at)
            .map((l, i) => (
              <p key={i}>
                {l.what}
                <br />
                <small>
                  {display(l.by)} · {time(l.at)}
                </small>
              </p>
            ))}
        </section>
      </div>
    </div>
  );
}
