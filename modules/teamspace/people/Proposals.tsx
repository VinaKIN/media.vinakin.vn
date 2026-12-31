import { circleList } from "../logic/groups";
import { roster, staffing } from "../logic/workforce";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CalendarClock,
  Check,
  ChevronRight,
  Clock3,
  FilePlus2,
  Inbox,
  Paperclip,
  Search,
  Star,
  Send,
  Users,
  MessageSquare,
  Download,
  Trash2,
  ShieldCheck,
  UserPlus,
  ClipboardCheck,
  FileSignature,
  ArrowLeftRight,
  Award,
  FileBadge,
  IdCard,
} from "lucide-react";
import { inbox, proposalSeat } from "./navigation";
import { Drawer } from "../Forms";
import { units, fold, cash, dateVN } from "../logic/model";
import { metadata } from "../logic/attachments";
import { access } from "./Documents";
import { initials, useDesk } from "./Desk";
import {
  changePlan,
  approvers,
  canSee,
  reviewer,
  type Plan,
  type PlanAction,
  type RequestItem,
} from "../flow/logic/plan";
import { sample, schema as labSchema } from "../flow/logic/model";
import { store, load, storePlan } from "../flow/logic/plan-store";
import {
  amountText,
  groups,
  groupNames,
  route,
  statusNames,
  requestPath,
  type Details,
} from "../flow/logic/proposals";
import type { Attachment } from "../logic/people-data";
import { usePinned } from "../../../shared/ui/PersonImage";
import { useSystemFeed } from "../../../shared/ui/SystemNotices";

function Steps({
  steps,
  current,
  status,
}: {
  steps: string[];
  current: number;
  status: string;
}) {
  return (
    <ol className="dx-steps">
      {steps.map((x, i) => (
        <li
          key={x}
          data-state={
            i < current
              ? "done"
              : i === current && status === "sent"
                ? "active"
                : ""
          }
        >
          <span>
            {i < current ? <Check size={15} /> : <Clock3 size={15} />}
          </span>
          {approvers[x]}
          {i === current && status === "sent" && <small>Đến lượt</small>}
        </li>
      ))}
    </ol>
  );
}
const tabs = [
  "Tất cả",
  "Đến lượt duyệt",
  "Quá hạn",
  "Chờ xử lý",
  "Đã chấp thuận",
  "Đã từ chối",
  "Đã trả lại",
  "Đã đánh dấu",
  "Đã lưu nháp",
];
const boxes = [
  [4, "Chờ tôi duyệt", Clock3],
  [2, "Tôi gửi", Send],
  [3, "Theo dõi", Users],
  [5, "Đã xử lý", Check],
] as const;
const services = [
  [
    "Bổ sung nhân sự",
    "Nhóm, số người còn thiếu, vị trí và ngày cần bổ sung",
    UserPlus,
  ],
  [
    "Đánh giá thử việc",
    "Nhân viên, kết quả, người đánh giá và ngày đề nghị",
    ClipboardCheck,
  ],
  [
    "Gia hạn hợp đồng",
    "Nhân viên, hợp đồng, thời hạn mới và ngày hiệu lực",
    FileSignature,
  ],
  [
    "Điều chuyển nhân sự",
    "Nhân viên, đơn vị hiện tại, nơi chuyển đến, ngày và người tiếp nhận",
    ArrowLeftRight,
  ],
  ["Bổ sung năng lực", "Nhân viên, kỹ năng, chứng chỉ và thời hạn", Award],
  [
    "Xác nhận công tác",
    "Mục đích, thời gian làm việc cần xác nhận và ngày nhận",
    FileBadge,
  ],
  [
    "Cấp lại thẻ nhân viên",
    "Lý do cấp lại, nơi làm việc và ngày cần nhận",
    IdCard,
  ],
] as const;
const label = (r: RequestItem) => r.detail?.group ?? r.category;
async function download(f: Attachment, i: number) {
  const blob = await access<Blob>(false, (s) => {
    const req = s.get(f.key);
    return () => req.result;
  });
  const name = "De-xuat-" + (i + 1) + "." + f.ext;
  if (!blob || (await metadata(new File([blob], name))).digest !== f.digest)
    throw Error();
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function Proposals() {
  const {
    book,
    params,
    today,
    role,
    go,
    message,
    demo,
    link,
    rows: members,
    d,
    editor,
  } = useDesk();
  const pinned = usePinned();
  const staff = book.staff.filter((p) => p.phase === 2);
  const actor = proposalSeat(role, params.get("seat") || pinned, book.staff);
  const me = staff.find((p) => p.id === actor);
  const key = demo ? store + ".sample" : store;
  const { mark, items } = useSystemFeed(actor, demo);
  const starKey = key + ".stars." + actor;
  const get = (name: string) => params.get(name) || "";
  const id = get("proposal"),
    tab = Object.hasOwn(tabs, Number(get("filter")))
      ? Number(get("filter"))
      : 0,
    box = [1, 2, 3, 4, 5].includes(Number(get("box"))) ? Number(get("box")) : 0,
    group = get("group");
  const team =
    editor && me && get("proposal") === "new" && get("fromTeam")
      ? circleList(d).find((g) => g.id === get("fromTeam"))
      : undefined;
  const gap = team
    ? staffing(roster(members, d), team, d.teamTargets?.[team.id]).gap
    : undefined;
  const need =
    team && gap && gap > 0
      ? team.name + " · Cần bổ sung " + gap + " người theo định biên."
      : "";
  const [state, set] = useState<Plan>(),
    [error, warn] = useState(""),
    [dirty, change] = useState(false),
    [finder, search] = useState(""),
    [selected, pick] = useState(need ? groups.indexOf("Tự do") : -1),
    [template, setTemplate] = useState(""),
    [remark, note] = useState(""),
    [stars, star] = useState<string[]>([]),
    [busy, wait] = useState(false);
  const active = useRef(false);
  const who = (code: string) =>
    approvers[code] ||
    book.staff.find((p) => p.id === code)?.name ||
    "Nhân viên";
  useEffect(() => {
    function refresh() {
      try {
        set(load(today, key));
        const saved = JSON.parse(localStorage.getItem(starKey) || "[]");
        star(Array.isArray(saved) ? saved : []);
        warn("");
      } catch {
        warn("Không đọc được sổ đề xuất. Bản lưu cũ vẫn được giữ nguyên.");
      }
    }
    refresh();
    function listen(e: StorageEvent) {
      if (e.key === key && id)
        warn("Đề xuất đã thay đổi ở trang khác. Đóng và mở lại để xem.");
      else if (e.key === key || e.key === starKey) refresh();
    }
    window.addEventListener("storage", listen);
    return () => window.removeEventListener("storage", listen);
  }, [today, key, starKey, id]);
  const close = () => {
    go({ proposal: "", fromTeam: "" });
    change(false);
    note("");
    warn("");
    pick(-1);
    setTemplate("");
    search("");
  };
  const open = (r: RequestItem) => {
    const item = items.find((n) => n.kind === "Đề xuất" && n.code === r.id);
    if (item) mark([item.key]);
    go({ proposal: r.id });
  };
  if (!state) return <p role="status">{error || "Đang tải đề xuất…"}</p>;
  const list = state.requests.filter((r) => canSee(r, actor));
  const current = list.find((r) => r.id === id);
  function favorite(code: string) {
    const next = stars.includes(code)
      ? stars.filter((x) => x !== code)
      : [...stars, code];
    try {
      localStorage.setItem(starKey, JSON.stringify(next));
      star(next);
    } catch {
      warn("Không lưu được đánh dấu.");
    }
  }
  async function run(action: PlanAction, files: File[] = []) {
    if (active.current || !state) return;
    const rev = state.rev;
    active.current = true;
    wait(true);
    warn("");
    const added: string[] = [];
    try {
      if (files.length && action.kind === "request" && action.detail) {
        if (files.length + action.detail.files.length > 10)
          throw Error("Chọn tối đa 10 tài liệu.");
        const extra = await Promise.all(files.map(metadata));
        action.detail.files = [...action.detail.files, ...extra];
        if (
          new Set(action.detail.files.map((f) => f.digest)).size !==
          action.detail.files.length
        )
          throw Error("Có tệp trùng nội dung.");
        await access(true, (s) => {
          extra.forEach((f, i) => {
            s.add(files[i].slice(), f.key);
            added.push(f.key);
          });
          return () => true;
        });
      }
      const commit = () => {
        const lab = localStorage.getItem("vk.workflow.local.1");
        const next = changePlan(
          load(today, key),
          action,
          actor,
          today,
          rev,
          book,
          lab && !demo ? labSchema.parse(JSON.parse(lab)) : sample(book, today),
        );
        storePlan(next, key);
        added.length = 0;
        set(next);
        change(false);
        note("");
        if (action.kind === "comment") return;
        close();
        if (action.kind === "request") {
          go({
            filter: action.draft ? "8" : "",
            section: "",
            box: "2",
            group: "",
            find: "",
            proposal: "",
          });
          message(action.draft ? "Đã lưu nháp" : "Đã gửi đề xuất");
        } else if (
          action.kind === "approve" &&
          next.requests.find((x) => x.id === action.id)?.status === "done"
        )
          message(
            "Đã duyệt đủ các cấp và tạo việc " +
              next.jobs[0].id +
              " trong Workflow.",
          );
        else message("Đã cập nhật đề xuất.");
      };
      if (navigator.locks) await navigator.locks.request(key, commit);
      else commit();
    } catch (e) {
      if (added.length)
        await access(true, (s) => {
          added.forEach((k) => s.delete(k));
          return () => true;
        }).catch(() => {});
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Kiểm tra dữ liệu và dung lượng lưu tệp. Chưa lưu thay đổi.",
      );
    } finally {
      active.current = false;
      wait(false);
    }
  }
  const overdue = (r: RequestItem) =>
    r.status === "sent" && !!r.detail?.due && r.detail.due < today;
  const filtered = list.filter(
    (r) =>
      inbox(r, actor, box) &&
      (!group || label(r) === group) &&
      fold([r.title, r.id, label(r), who(r.createdBy)].join(" ")).includes(
        fold(get("find")),
      ),
  );
  const matchTab = (r: RequestItem, i: number) =>
    [
      true,
      reviewer(r) === actor,
      overdue(r),
      r.status === "sent",
      r.status === "done",
      r.status === "refused",
      r.status === "returned",
      stars.includes(r.id),
      r.status === "draft",
    ][i];
  const rows = filtered.filter((r) => matchTab(r, tab));
  const job = current && state.jobs.find((j) => j.source === current.id);
  const isEdit =
    current?.createdBy === actor &&
    ["returned", "draft"].includes(current.status);
  const workflow = (type: string, view: string) =>
    link("workflow") +
    "?tab=" +
    type +
    "&role=" +
    encodeURIComponent(actor) +
    "&view=" +
    encodeURIComponent(view);
  return (
    <section className="dx">
      <div className="dx-bar">
        <label className="dx-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Tìm mã, tiêu đề, người gửi…"
            aria-label="Tìm kiếm đề xuất"
            value={get("find")}
            onChange={(e) => go({ find: e.target.value })}
          />
        </label>
        {!demo && (
          <a
            className="ts-btn pp-hr-requests"
            href={
              link("hr") + "#requests?status=" + encodeURIComponent("Chờ duyệt")
            }
            title="Đơn nghỉ, đi trễ, về sớm và làm thêm đang chờ duyệt trong Chấm công"
          >
            <CalendarClock size={17} /> Đơn chấm công
          </a>
        )}
        {me && (
          <button
            className="ts-btn"
            onClick={() => {
              pick(groups.indexOf("Tự do"));
              go({ proposal: "new" });
            }}
          >
            Đề xuất nhân sự
          </button>
        )}
        {me && (
          <button
            className="ts-btn ts-main"
            onClick={() => go({ proposal: "new" })}
          >
            <FilePlus2 size={17} />
            Tạo đề xuất
          </button>
        )}
      </div>
      {get("section") === "services" && (
        <section className="pp-box pt-report">
          <div className="pp-bar">
            <h3 className="pp-grow">Chọn mẫu yêu cầu</h3>
            <button className="pp-link" onClick={() => go({ tab: "messages" })}>
              Trao đổi hồ sơ ↗
            </button>
          </div>
          {me ? (
            <div className="pt-services">
              {services.map(([title, hint, Icon]) => (
                <button
                  key={title}
                  onClick={() => {
                    setTemplate(title);
                    pick(groups.indexOf("Tự do"));
                    go({ proposal: "new" });
                  }}
                >
                  <Icon size={19} />
                  <b>{title}</b>
                  <small>{hint}</small>
                </button>
              ))}
            </div>
          ) : (
            <small>
              Tài khoản đang chọn chỉ xử lý đề xuất. Chọn hồ sơ nhân viên đang
              làm việc để gửi yêu cầu.
            </small>
          )}
          <small>
            Nhân sự đối chiếu chứng từ sau khi duyệt. Đơn nghỉ và làm thêm được
            xử lý tại Chấm công.
          </small>
        </section>
      )}
      {!id && error && (
        <p role="alert" className="ts-error">
          {error}
        </p>
      )}
      <div className="pp-box pp-mail">
        <div className="pp-queues" aria-label="Hộp đề xuất">
          {boxes.map(([i, name, Icon]) => (
            <button
              key={i}
              aria-pressed={box === i}
              onClick={() =>
                go({
                  box: box === i ? "" : String(i),
                  section: "",
                  filter: "",
                  group: "",
                  find: "",
                })
              }
            >
              <Icon size={17} />
              <span>{name}</span>
              <b>{list.filter((r) => inbox(r, actor, i)).length}</b>
            </button>
          ))}
        </div>
        <div className="pp-bar">
          <button
            className="pp-chip"
            aria-pressed={box === 0}
            onClick={() =>
              go({ box: "", section: "", filter: "", group: "", find: "" })
            }
          >
            Tất cả đề xuất · {list.length}
          </button>
          {box === 1 && <b>Gửi đến tôi</b>}
          <select
            aria-label="Lọc theo nhóm"
            value={group}
            onChange={(e) => go({ group: e.target.value })}
          >
            <option value="">Tất cả nhóm</option>
            {[...new Set([...groupNames, ...list.map(label)])].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Trạng thái đề xuất"
            value={tab}
            onChange={(e) => go({ filter: e.target.value })}
          >
            {tabs.map((x, i) => (
              <option key={x} value={i}>
                {i === 0 ? "Mọi trạng thái" : x} ·{" "}
                {filtered.filter((r) => matchTab(r, i)).length}
              </option>
            ))}
          </select>
          {(group || tab !== 0 || get("find")) && (
            <button
              className="pp-link"
              onClick={() => go({ find: "", filter: "", group: "" })}
            >
              Bỏ lọc
            </button>
          )}
        </div>
        <div className="dx-body">
          <div className="dx-columns">
            <span>Đề xuất · {rows.length}</span>
            <span>Tiến độ</span>
            <span>Người gửi</span>
            <span>Thời hạn</span>
          </div>
          {rows.map((r) => (
            <div className="dx-row" key={r.id}>
              <button
                className="dx-star"
                aria-label={"Đánh dấu " + r.id}
                aria-pressed={stars.includes(r.id)}
                onClick={() => favorite(r.id)}
              >
                <Star
                  size={17}
                  fill={stars.includes(r.id) ? "currentColor" : "none"}
                />
              </button>
              <button className="dx-open" onClick={() => open(r)}>
                <span>
                  <b>{r.title}</b>
                  <small>
                    {r.id} · {label(r)}
                    {r.amount > 0 && " · " + cash(r.amount)}
                  </small>
                </span>
                <span>
                  <span className="dx-state" data-state={r.status}>
                    {reviewer(r)
                      ? "Chờ " + approvers[reviewer(r)!]
                      : statusNames[r.status]}
                  </span>
                </span>
                <span className="dx-person">
                  <i>{initials(who(r.createdBy))}</i>
                  {who(r.createdBy)}
                </span>
                <span className={overdue(r) ? "dx-red" : ""}>
                  {r.detail?.due ? dateVN(r.detail.due) : "—"}
                  {overdue(r) && <small>Quá hạn</small>}
                </span>
              </button>
            </div>
          ))}
          {!rows.length && (
            <div className="dx-empty">
              <Inbox size={30} />
              <b>Chưa có đề xuất trong mục này</b>
              <span>Thử chọn Tất cả hoặc thay đổi bộ lọc.</span>
            </div>
          )}
        </div>
      </div>
      {!demo && (
        <p className="dx-foot">
          <ShieldCheck size={16} />
          Duyệt đủ cấp sẽ tạo việc trong Workflow. Hệ thống chưa thực hiện chi
          tiền.
        </p>
      )}
      {id && (
        <Drawer
          title={
            id === "new"
              ? selected < 0
                ? "Chọn nhóm đề xuất"
                : "Tạo đề xuất"
              : (current?.id ?? "Đề xuất")
          }
          close={() => {
            if (!busy) close();
          }}
          dirty={dirty}
          error={error}
        >
          <div className="ts-body dx-detail">
            {id === "new" && me && selected < 0 ? (
              <>
                <label className="dx-search">
                  <Search size={18} />
                  <input
                    aria-label="Tìm nhóm"
                    placeholder="Tìm nhóm đề xuất…"
                    value={finder}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                {groupNames.map(
                  (x, i) =>
                    fold(x).includes(fold(finder)) && (
                      <button
                        className="dx-group"
                        key={x}
                        onClick={() => pick(i)}
                      >
                        <FilePlus2 size={18} />
                        {x}
                        <ChevronRight size={16} />
                      </button>
                    ),
                )}
                {!groupNames.some((x) => fold(x).includes(fold(finder))) && (
                  <p>Không tìm thấy nhóm phù hợp.</p>
                )}
              </>
            ) : me && ((id === "new" && selected >= 0) || isEdit) ? (
              <Compose
                person={me}
                record={current}
                group={selected}
                need={need}
                template={template}
                run={run}
                busy={busy}
                dirty={() => change(true)}
              />
            ) : !current ? (
              <p>Không có đề xuất trong phạm vi của bạn.</p>
            ) : (
              <>
                <div className="dx-summary">
                  <small>
                    {label(current)} · {statusNames[current.status]}
                  </small>
                  <h2>{current.title}</h2>
                  <b>{cash(current.amount)}</b>
                  <small>{amountText(current.amount)}</small>
                </div>
                <section>
                  <h3>Tiến trình phê duyệt</h3>
                  <Steps
                    steps={route(current)}
                    current={current.stage}
                    status={current.status}
                  />
                </section>
                <section>
                  <h3>Nội dung đề xuất</h3>
                  <dl>
                    {Object.entries({
                      "Người gửi": who(current.createdBy),
                      "Kính gửi": current.detail?.recipient,
                      "Ngày tạo": dateVN(current.trail.at(-1)!.on),
                      "Thời hạn":
                        current.detail?.due && dateVN(current.detail.due),
                      "Theo dõi": current.detail?.watchers.map(who).join(", "),
                    }).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                  <p>{current.note}</p>
                  {current.detail?.files.map((f, i) => (
                    <button
                      key={f.key}
                      className="ts-btn"
                      onClick={() =>
                        void download(f, i).catch(() =>
                          warn(
                            "Tệp không có trên thiết bị này hoặc đã thay đổi.",
                          ),
                        )
                      }
                    >
                      <Download size={15} />
                      Tài liệu {i + 1} · {f.ext.toUpperCase()}
                    </button>
                  ))}
                  {!demo && (
                    <div className="pp-bar">
                      <a className="pp-link" href={workflow("requests", id)}>
                        Mở trong Workflow
                      </a>
                      {job && (
                        <a className="pp-link" href={workflow("work", job.id)}>
                          Công việc {job.id}
                        </a>
                      )}
                    </div>
                  )}
                </section>
                {reviewer(current) === actor && (
                  <section>
                    <h3>Đến lượt bạn duyệt</h3>
                    <label>
                      Lý do trả lại hoặc từ chối
                      <textarea
                        id="dx-reason"
                        placeholder="Bắt buộc khi trả lại hoặc từ chối"
                        maxLength={260}
                        onChange={(e) => change(!!e.target.value)}
                      />
                    </label>
                    <div className="pp-bar">
                      {(["return", "refuse", "approve"] as const).map(
                        (kind) => (
                          <button
                            key={kind}
                            disabled={busy}
                            className={
                              "ts-btn " + (kind === "approve" ? "ts-main" : "")
                            }
                            onClick={() =>
                              void run(
                                kind === "approve"
                                  ? { kind, id }
                                  : {
                                      kind,
                                      id,
                                      note: (
                                        document.getElementById(
                                          "dx-reason",
                                        ) as HTMLTextAreaElement
                                      ).value,
                                    },
                              )
                            }
                          >
                            {kind === "approve"
                              ? "Chấp thuận"
                              : kind === "return"
                                ? "Trả lại"
                                : "Từ chối"}
                          </button>
                        ),
                      )}
                    </div>
                  </section>
                )}
                <section>
                  <h3>Lịch sử & thảo luận</h3>
                  {current.trail.map((t, i) => (
                    <div className="dx-line" key={i}>
                      <small>
                        {who(t.by)} · {dateVN(t.on)}
                      </small>
                      <p>{t.text}</p>
                    </div>
                  ))}
                  {current.status !== "draft" && (
                    <>
                      <textarea
                        aria-label="Nội dung thảo luận"
                        placeholder="Viết ý kiến…"
                        maxLength={260}
                        value={remark}
                        onChange={(e) => {
                          note(e.target.value);
                          change(!!e.target.value);
                        }}
                      />
                      <button
                        className="ts-btn"
                        disabled={busy || !remark.trim()}
                        onClick={() =>
                          void run({ kind: "comment", id, note: remark })
                        }
                      >
                        <MessageSquare size={16} />
                        Gửi ý kiến
                      </button>
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        </Drawer>
      )}
    </section>
  );
}
type Person = ReturnType<typeof useDesk>["book"]["staff"][number];
function Compose({
  person,
  record: r,
  need,
  template,
  group,
  run,
  busy,
  dirty,
}: {
  person: Person;
  record?: RequestItem;
  group: number;
  need: string;
  template: string;
  run: (a: PlanAction, f?: File[]) => Promise<void>;
  busy: boolean;
  dirty: () => void;
}) {
  const { book } = useDesk();
  const existing = r?.detail;
  const [amount, sum] = useState(r?.amount ? String(r.amount) : ""),
    [direct, assign] = useState<NonNullable<Details["direct"]>>(
      existing?.direct ?? "manager",
    );
  const [files, keep] = useState(existing?.files ?? []),
    [newFiles, add] = useState<File[]>([]),
    [issue, warn] = useState("");
  const index = existing
    ? groupNames.indexOf(existing.group)
    : r
      ? groups.findIndex((x) => x === r.category)
      : group;
  const category = groups[index],
    free = category === "Tự do",
    money = free ? 0 : Number(amount);
  const initial = need ? "Bổ sung nhân sự" : template;
  const [subject, setSubject] = useState(r?.title ?? initial);
  const [hint, setHint] = useState<string>(
    services.find((s) => s[0] === initial)?.[1] ?? "",
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (name: string) => String(data.get(name) ?? "").trim();
    const draft =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "draft";
    if (!Number.isSafeInteger(money))
      return warn("Nhập số tiền nguyên hợp lệ.");
    if (
      !draft &&
      (!get("recipient") || !get("note") || (!free && (!get("due") || !money)))
    )
      return warn("Điền đủ các mục bắt buộc và kiểm tra số tiền.");
    warn("");
    void run(
      {
        kind: "request",
        id: r?.id,
        draft,
        title: get("title"),
        category,
        amount: money,
        note: get("note"),
        source: r?.source ?? "",
        detail: {
          recipient: get("recipient"),
          due: get("due"),
          group: groupNames[index],
          direct: free ? direct : undefined,
          files,
          watchers: data.getAll("watcher").map(String),
        },
      },
      newFiles,
    );
  }
  return (
    <form onSubmit={submit} onChange={dirty} className="dx-create">
      {r?.status === "returned" && (
        <div className="pp-info">
          {r.trail.find((t) => t.text.startsWith("Cần bổ sung"))?.text}
        </div>
      )}
      <div className="dx-summary">
        <small>Nhóm đề xuất</small>
        <h3>{groupNames[index]}</h3>
        <span>
          {person.name} · {units[person.org]} · {person.title}
        </span>
      </div>
      {free && !r && (
        <label>
          Mẫu đề xuất nhân sự
          <select
            defaultValue={initial}
            onChange={(e) => {
              const name = e.target.value;
              setHint(e.target.selectedOptions[0].dataset.hint || "");
              if (
                !subject ||
                Array.from(e.target.options).some((o) => o.value === subject)
              )
                setSubject(name);
            }}
          >
            <option value="">Tự soạn</option>
            {services.map(([title, hint]) => (
              <option key={title} data-hint={hint}>
                {title}
              </option>
            ))}
          </select>
          <small>
            Duyệt đề xuất xong, Nhân sự đối chiếu và cập nhật hồ sơ.
          </small>
        </label>
      )}
      <label>
        Tên đề xuất *
        <input
          name="title"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          required
          maxLength={96}
        />
      </label>
      <label>
        Kính gửi *
        <input
          name="recipient"
          defaultValue={existing?.recipient ?? "Trưởng bộ phận"}
          maxLength={100}
        />
      </label>
      {free ? (
        <label>
          Người duyệt
          <select
            value={direct}
            onChange={(e) => assign(e.target.value as typeof direct)}
          >
            {Object.entries(approvers).map(([id, x]) => (
              <option value={id} key={id}>
                {x}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          Số tiền đề nghị (đồng) *
          <input
            inputMode="numeric"
            name="amount"
            value={amount ? money.toLocaleString("vi-VN") : ""}
            onChange={(e) => sum(e.target.value.replace(/[^0-9]/g, ""))}
          />
          <small>{amountText(money)}</small>
        </label>
      )}
      <label>
        Mục đích *
        <textarea
          name="note"
          placeholder={hint}
          defaultValue={r?.note ?? need}
          maxLength={300}
        />
      </label>
      <label>
        {free ? "Thời hạn xử lý" : "Thời hạn thanh toán *"}
        <input type="date" name="due" defaultValue={existing?.due} />
      </label>
      <section>
        <h3>Người duyệt</h3>
        <Steps
          steps={free ? [direct] : requestPath(money)}
          current={0}
          status="sent"
        />
      </section>
      <details>
        <summary>
          <Users size={16} />
          Người theo dõi
        </summary>
        <small>Người được chọn có thể xem phiếu và tệp sau khi gửi.</small>
        <div className="dx-watch">
          {book.staff
            .filter((p) => p.phase === 2 && p.id !== person.id)
            .map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  name="watcher"
                  value={p.id}
                  defaultChecked={existing?.watchers.includes(p.id)}
                />
                {p.name}
              </label>
            ))}
        </div>
      </details>
      <label>
        <span>
          <Paperclip size={15} /> Tài liệu đính kèm · tối đa 10 tệp
        </span>
        <input
          type="file"
          multiple
          accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg"
          onChange={(e) => {
            add([...newFiles, ...Array.from(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <small>
          PDF, Word, Excel, PNG, JPG · tối đa 10 MB mỗi tệp. Chỉ dùng tài liệu
          giả định.
        </small>
      </label>
      {files.map((f, i) => (
        <button
          type="button"
          key={f.key}
          className="ts-btn"
          onClick={() => {
            keep(files.filter((x) => x !== f));
            dirty();
          }}
        >
          Tài liệu {i + 1} · {f.ext}
          <Trash2 size={15} />
        </button>
      ))}
      {newFiles.map((f, i) => (
        <button
          className="ts-btn"
          type="button"
          key={i}
          onClick={() => add(newFiles.filter((_, j) => i !== j))}
        >
          {f.name}
          <Trash2 size={15} />
        </button>
      ))}
      {issue && (
        <p className="ts-error" role="alert">
          {issue}
        </p>
      )}
      <div className="pp-bar dx-footer">
        <button className="ts-btn" value="draft" disabled={busy}>
          Lưu nháp
        </button>
        <button className="ts-btn ts-main" disabled={busy}>
          <Send size={15} />
          {r?.status === "returned" ? "Gửi lại" : "Gửi duyệt"}
        </button>
      </div>
    </form>
  );
}
