import { QualitySummary } from "./Readiness";
import { PersonImage } from "../../../shared/ui/PersonImage";
import { photoOf } from "../logic/personal";
import { ContactSummary } from "./IntakeFields";
import { useState, useRef } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FileCheck2,
  FileClock,
  FileText,
  FolderOpen,
  GitBranch,
  LayoutGrid,
  ListChecks,
  MapPin,
  Pencil,
  ScrollText,
  Sparkle,
  UserRound,
  Waypoints,
} from "lucide-react";
import { type Row } from "../logic/directory";
import { shifts, units } from "../logic/model";
import {
  checks,
  exitChecks,
  exitStages,
  intakeStages,
} from "../logic/people-data";
import { useDesk, dt, initials, panels, Status } from "./Desk";

type Move = (tab: number) => void;
type Props = { p: Row; move: Move };

// Phác thảo kiến trúc bằng đường nét, giữ sắc độ nhẹ phía sau danh tính.
function Skyline() {
  return (
    <svg
      className="pf-sky"
      viewBox="0 0 460 200"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMaxYMax meet"
    >
      <defs>
        <linearGradient id="pf-west" x1="0" x2="1" y1="0" y2=".35">
          <stop stopColor="#1b395b" />
          <stop offset="1" stopColor="#31597c" />
        </linearGradient>
        <linearGradient id="pf-east" x1="0" x2="1" y1="1" y2="0">
          <stop stopColor="#132b48" />
          <stop offset="1" stopColor="#0e2038" />
        </linearGradient>
      </defs>
      <g stroke="#e7c58d" strokeWidth=".6" opacity=".56">
        <path d="M6 200Q290 146 427 0M124 200Q320 152 434 0" />
        <path d="M372 0V200M0 135H460" opacity=".36" />
        <path d="M372 130l5 5-5 5-5-5z" fill="#ecd09a" />
      </g>
      {[
        [107, 119, 54],
        [181, 77, 76],
        [391, 53, 87],
        [288, 17, 84],
        [368, 101, 68],
        [231, 133, 62],
        [122, 162, 72],
      ].map(([x, y, w], idx) => {
        const h = 207 - y,
          a = w * 0.6,
          b = w * 0.4;
        return (
          <g
            key={x}
            transform={"translate(" + x + " " + y + ")"}
            stroke={idx === 3 ? "#f7d69d" : "#adcbe2"}
            strokeWidth=".65"
            strokeOpacity={idx === 3 ? ".8" : ".46"}
          >
            <path
              d={`M${-a} ${a * 0.48}L0 0V${h}H${-a}Z`}
              fill="url(#pf-west)"
            />
            <path d={`M${b} ${b * 0.56}L0 0V${h}H${b}Z`} fill="url(#pf-east)" />
            {Array.from({ length: 7 }, (_, n) => (
              <path
                key={n}
                opacity=".57"
                d={`M${(-a * (n + 1)) / 8} ${(a * 0.48 * (n + 1)) / 8}V${h}M${(b * (n + 1)) / 8} ${(b * 0.56 * (n + 1)) / 8}V${h}`}
              />
            ))}
            {Array.from({ length: Math.ceil(h / 9) }, (_, n) => (
              <path
                key={n}
                opacity={n % 5 === 0 ? ".9" : ".4"}
                d={`M${-a} ${5 + n * 9 + a * (0.48 - n * 0.014)}L0 ${5 + n * 9}l${b} ${b * (0.56 - n * 0.014)}`}
              />
            ))}
          </g>
        );
      })}
      <path stroke="#f8d292" strokeWidth="1.2" d="M56 207Q355 166 460 47" />
    </svg>
  );
}

function EmployeeCode({ id }: { id: string }) {
  const [result, setResult] = useState("");
  const code = useRef<HTMLSpanElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setResult("Đã sao chép");
    } catch {
      if (code.current) window.getSelection()?.selectAllChildren(code.current);
      setResult("Hãy sao chép mã đã chọn");
    }
  }
  return (
    <button
      className="pf-code"
      title="Sao chép mã nhân viên"
      aria-label={"Sao chép mã nhân viên " + id}
      onClick={copy}
      onBlur={() => setResult("")}
    >
      <span ref={code}>{id}</span>
      {result ? <Check size={13} /> : <Copy size={13} />}
      <span role="status">{result}</span>
    </button>
  );
}

export function ProfileHero({ p, move }: Props) {
  const { edit, editor, go } = useDesk();
  return (
    <div className="pp-banner">
      {photoOf(p, "cover") && (
        <div className="pc-cover">
          <PersonImage token={photoOf(p, "cover")?.file.key} />
        </div>
      )}
      <Skyline />
      <div className="pf-id">
        <button
          className="pf-seal"
          aria-label="Mở ảnh và hồ sơ cá nhân"
          onClick={() => go({ tab: "personal", person: p.id })}
        >
          <PersonImage token={photoOf(p, "avatar")?.file.key}>
            {initials(p.name)}
          </PersonImage>
          <Sparkle size={13} fill="currentColor" />
        </button>
        <div>
          <div className="pf-title">
            <h2>{p.name}</h2>
            <Status p={p} />
          </div>
          <p>{p.title}</p>
          <div className="pf-meta">
            <EmployeeCode id={p.id} />
            <span>
              <Building2 size={14} />
              {p.department}
            </span>
            <span>
              <MapPin size={14} />
              {p.branch}
            </span>
          </div>
        </div>
      </div>
      <div className="pf-actions">
        {editor && (
          <button
            className="pf-primary"
            onClick={() => edit({ id: p.id, action: "edit" })}
          >
            <Pencil size={15} />
            Sửa hồ sơ
          </button>
        )}
        <button onClick={() => move(1)}>
          <FileText size={16} />
          Hợp đồng
        </button>
        {editor && !p.quit && (
          <button
            aria-label="Ghi nhận quyết định"
            onClick={() => edit({ id: p.id, action: "order" })}
          >
            <ScrollText size={16} />
            <span>
              <span>Ghi nhận </span>quyết định
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

const icons = [LayoutGrid, FileCheck2, GitBranch];
export function ProfileTabs({ tab, move }: { tab: number; move: Move }) {
  const { editor } = useDesk();
  return (
    <div className="pp-tabs">
      {panels.slice(0, 3).map((label, i) => {
        const Icon = icons[i];
        return (
          <button
            key={label}
            aria-label={label}
            aria-pressed={tab === i}
            onClick={() => move(i)}
          >
            <Icon size={16} />
            <span>{label}</span>
            <span aria-hidden="true">
              {["Tổng quan", "Hợp đồng", "Công tác"][i]}
            </span>
          </button>
        );
      })}
      <div className={"pf-select" + (tab >= 3 ? " selected" : "")}>
        <span>{tab >= 3 ? panels[tab] : "Thêm"}</span>
        <ChevronDown size={15} />
        <select
          aria-label="Thêm tab hồ sơ"
          value={tab >= 3 ? tab : ""}
          onChange={(e) => move(Number(e.target.value))}
        >
          <option value="" disabled>
            Thêm
          </option>
          {panels.slice(3, editor ? undefined : 9).map((t, i) => (
            <option key={t} value={i + 3}>
              {t}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

type SummaryProps = Props & { pending: number; late: number };
function Snapshot({ p, move, pending, late }: SummaryProps) {
  const { d } = useDesk();
  const expires =
    p.due === undefined
      ? p.contract
        ? "Không có ngày hết hạn"
        : "Chưa có hiệu lực"
      : p.due === 0
        ? "Hết hạn hôm nay"
        : p.due < 0
          ? "Đã hết hạn"
          : "Còn " + p.due + " ngày";
  return (
    <div className="pf-stats" role="group" aria-label="Tóm tắt hồ sơ">
      <button onClick={() => move(4)}>
        <span className="pf-ring">
          <svg viewBox="0 0 52 52" fill="none" strokeWidth="4">
            <circle cx="26" cy="26" r="23" stroke="var(--pp-stroke)" />
            <circle
              cx="26"
              cy="26"
              r="23"
              stroke="currentColor"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={100 - p.percent}
            />
          </svg>
          <b>{p.percent}%</b>
        </span>
        <span>
          <small>Đã khai giấy tờ</small>
          <strong>
            {d.docs.length - p.missing.length}/{d.docs.length} giấy tờ
          </strong>
        </span>
        <ChevronRight size={15} />
      </button>
      <button onClick={() => move(1)}>
        <i>
          <FileClock size={22} />
        </i>
        <span>
          <small>Hợp đồng</small>
          <strong>{p.contract ? expires : "Chưa ghi nhận"}</strong>
        </span>
        <ChevronRight size={15} />
      </button>
      <button onClick={() => move(7)}>
        <i>
          <ListChecks size={23} />
        </i>
        <span>
          <small>Công việc & KPI</small>
          <strong>
            {pending} việc mở{late > 0 && <em> · {late} trễ</em>}
          </strong>
        </span>
        <ChevronRight size={15} />
      </button>
    </div>
  );
}

function WorkDetails({ p }: { p: Row }) {
  const { rows, editor, link, demo, linked } = useDesk();
  const code = p.info.standard?.attendance || p.id;
  const verified = editor && linked.has(code);
  const fields = [
    ["Mã nhân viên", p.id],
    ["Ngày vào làm", dt(p.joined)],
    ["Khối", units[p.org]],
    ["Chi nhánh", p.branch],
    ["Phòng ban", p.department],
    ["Tổ hoặc nhóm", p.team],
    ["Vị trí", p.position],
    ["Chức danh", p.title],
    ["Ca làm việc", shifts[p.shift]],
    ["Quản lý trực tiếp", rows.find((r) => r.id === p.manager)?.name],
    ["Ngày sinh", dt(p.info.birthday)],
  ];
  return (
    <section className="pp-box pf-work">
      <h3>
        <BriefcaseBusiness size={18} />
        Thông tin công tác
      </h3>
      <dl>
        {fields.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {!demo && (
        <a
          href={
            link("hr") +
            (verified ? "#people?linked=1" : editor ? "#people" : "")
          }
          onClick={() => {
            if (verified) sessionStorage.setItem("vk.people.open", code);
          }}
        >
          <BadgeCheck size={16} />
          {verified
            ? "Mở hồ sơ chấm công"
            : editor
              ? "Đối chiếu mã chấm công"
              : "Mở Chấm công & Đơn từ"}
          <ArrowUpRight size={14} />
        </a>
      )}
    </section>
  );
}

function Attention({ p, move }: Props) {
  const { alerts, link } = useDesk();
  const active = alerts.filter((a) => a.id === p.id && !a.done);
  return (
    <section className="pp-box pf-attention">
      <h3>
        <CalendarClock size={18} />
        Cần chú ý<span>{active.length}</span>
      </h3>
      {active.length === 0 && (
        <p>
          <CheckCircle2 size={18} />
          Không có nhắc việc đang chờ.
        </p>
      )}
      {active.map((a) => {
        const isDoc = a.kind === "Giấy tờ",
          isCode = a.kind === "Đối chiếu mã";
        const Icon = isDoc
          ? FolderOpen
          : isCode
            ? UserRound
            : a.tab === 1
              ? FileClock
              : ClipboardCheck;
        const heading = isDoc
          ? "Bổ sung " + p.missing.length + " giấy tờ"
          : isCode
            ? "Đối chiếu chấm công"
            : a.tab === 1 && p.due !== undefined
              ? a.kind +
                (p.due < 0
                  ? " đã hết hạn"
                  : p.due === 0
                    ? " hết hạn hôm nay"
                    : " sắp hết hạn")
              : a.kind;
        const note = isDoc ? p.missing.join(", ") : a.note;
        const content = (
          <>
            <i>
              <Icon size={17} />
            </i>
            <span>
              <b>{heading}</b>
              <small>
                {note}
                {a.date && " · " + dt(a.date)}
              </small>
            </span>
          </>
        );
        if (isCode)
          return (
            <a key={a.key} href={link("hr") + "#people"}>
              {content}
              <ArrowUpRight size={16} />
            </a>
          );
        if (a.tab === 0 && a.kind !== "Tiếp nhận")
          return <div key={a.key}>{content}</div>;
        return (
          <button
            key={a.key}
            onClick={() => {
              if (a.tab) move(a.tab);
              else {
                const steps = document.querySelector<HTMLDetailsElement>(
                  ".pp-profile .pf-steps",
                );
                if (steps) {
                  steps.open = true;
                  steps.querySelector("summary")?.focus();
                }
              }
            }}
          >
            {content}
            <ChevronRight size={16} />
          </button>
        );
      })}
    </section>
  );
}

function Journey({ p }: { p: Row }) {
  const { edit, editor } = useDesk();
  const f = p.info,
    stage = p.quit ? f.exit : f.stage,
    steps = p.quit ? exitStages : intakeStages;
  return (
    <details className="pf-steps">
      <summary>
        <Waypoints size={18} />
        {p.quit ? "Nghỉ việc" : "Tiếp nhận"}
        <span>{steps[stage]}</span>
        <span className="pf-track">
          {steps.map((s, i) => (
            <i key={s} data-filled={stage >= i} />
          ))}
        </span>
        <ChevronDown size={17} />
      </summary>
      <div>
        <p>
          {f.owner}
          {f.due && " · Hạn " + dt(f.due)}
        </p>
        {(p.quit ? exitChecks : checks).map((x, i) => (
          <small key={x}>
            <span>{stage > i ? "✓" : "○"}</span>
            {x}
          </small>
        ))}
        {editor && stage < steps.length - 1 && (
          <button
            className="ts-btn"
            onClick={() =>
              edit({ id: p.id, action: p.quit ? "quit" : "stage" })
            }
          >
            Chuyển bước
          </button>
        )}
      </div>
    </details>
  );
}

export function ProfileOverview({ p, move, pending, late }: SummaryProps) {
  return (
    <>
      <Snapshot p={p} move={move} pending={pending} late={late} />
      <QualitySummary p={p} move={move} />
      <div className="pf-grid">
        <WorkDetails p={p} />
        <div className="pf-next">
          <Attention p={p} move={move} />
          <Journey p={p} />
        </div>
        <ContactSummary p={p} />
      </div>
    </>
  );
}
