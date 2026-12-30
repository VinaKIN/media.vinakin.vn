import { ProjectPhotos } from "../../../shared/ui/ProjectPhotos";
import { photoKey } from "../../../shared/ui/project-photo";
import { Artwork } from "./Artwork";
import { useState, useEffect, useRef } from "react";
import { CheckCheck, Search, Plus, Save } from "lucide-react";
import { qrPath } from "../../../lib/group/qr";
import { useSales } from "../useSales";
import { vi, plus } from "../../../lib/crm/sales-calc";
import {
  type Board,
  type Job,
  initialBoard,
  checklist,
  teams,
  parseBoard,
  saveBoard,
  move,
  slotProblem,
} from "../../../lib/crm/atelier";
import { photo } from "./photos";

function read(key: string, today: string) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? initialBoard(today) : parseBoard(raw);
  } catch {
    return null;
  }
}
export function Service() {
  const m = useSales();
  const [board, set] = useState<Board | null>(null);
  const key =
    "vk.atelier.field.v1." +
    m.role +
    "." +
    encodeURIComponent(m.previewProfile || "local");
  const [error, warn] = useState(""),
    [changed, stale] = useState(false),
    [edit, select] = useState<Job | null>(null);
  const [date, day] = useState(m.today),
    [filter, team] = useState(""),
    [code, input] = useState(""),
    [split, slide] = useState(50);
  const busy = useRef(false);
  useEffect(() => {
    const reload = () => {
      const saved = read(key, m.today);
      set(saved);
      if (!saved)
        warn("Không đọc được lịch đã lưu. Dữ liệu cũ được giữ nguyên.");
    };
    const watch = (e: StorageEvent) => {
      if (e.key === key || e.key === null) stale(true);
    };
    const timer = window.setTimeout(reload, 0);
    window.addEventListener("storage", watch);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", watch);
    };
  }, [key, m.today]);
  if (!board) return <p role="status">{error || "Đang mở lịch…"}</p>;
  const jobs = board.jobs;
  const original = jobs.find((x) => x.id === edit?.id);
  const dirty = edit && JSON.stringify(original) !== JSON.stringify(edit);
  function open(job: Job) {
    if (dirty) {
      warn("Lưu hoặc bỏ thay đổi của phiếu hiện tại trước.");
      return;
    }
    day(job.day);
    team("");
    select(job);
    warn("");
  }
  async function write(job: Job) {
    if (!board || busy.current) return;
    busy.current = true;
    try {
      const next = move(board, job);
      if (!navigator.locks)
        throw Error("Cần trình duyệt hỗ trợ khóa ghi để lưu lịch an toàn.");
      await navigator.locks.request(key, () => {
        const saved = saveBoard(board, localStorage.getItem(key), next);
        localStorage.setItem(key, JSON.stringify(saved));
        set(saved);
      });
      warn("");
      select(job);
      day(job.day);
      team("");
      m.say(
        job.signed ? "Đã ký thử và khóa phiếu." : "Đã cập nhật lịch trên máy.",
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không lưu được lịch trên máy.");
    } finally {
      busy.current = false;
    }
  }
  const add = (job?: Job) => {
    const id =
      "BH-" + (Math.max(100, ...jobs.map((x) => Number(x.id.slice(3)))) + 1);
    open({
      id,
      name: job?.name || "",
      kind: job ? "Bảo hành" : "Lắp đặt",
      start: 10,
      day: date,
      team: job ? "C" : "B",
      note: job ? "Tiếp theo " + job.id : "",
      checks: [false, false, false],
      signed: false,
    });
  };
  const qr = edit && qrPath(edit.id);
  const problem = edit ? slotProblem(board, edit) : "";
  const tight =
    edit &&
    jobs.some(
      (j) =>
        j.id !== edit.id &&
        j.day === edit.day &&
        j.team === edit.team &&
        Math.abs(j.start - edit.start) === 2,
    );
  return (
    <>
      <p>
        Lịch mô phỏng riêng · ca 2 giờ · không điều thợ thật. Chọn phiếu hoặc
        kéo sang một ô trống.
      </p>
      <div className="at-tools">
        <input
          type="date"
          aria-label="Ngày điều phối"
          value={date}
          onChange={(e) => {
            if (e.target.value) day(e.target.value);
          }}
        />
        <button onClick={() => day(m.today)}>Hôm nay</button>
        <button onClick={() => day(plus(date, 1))}>Ngày sau</button>
        <select
          value={filter}
          aria-label="Đội thợ"
          onChange={(e) => team(e.target.value)}
        >
          <option value="">Tất cả đội</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const found = jobs.find((j) => j.id === code.trim().toUpperCase());
            if (found) open(found);
            else warn("Không tìm thấy mã bảo hành.");
          }}
        >
          <input
            aria-label="Mã bảo hành"
            placeholder="BH-101"
            value={code}
            onChange={(e) => input(e.target.value)}
          />
          <button>
            <Search size={15} />
            Tra mã
          </button>
        </form>
        <button className="at-main" onClick={() => add()}>
          <Plus size={16} />
          Tạo phiếu việc
        </button>
      </div>
      {changed && (
        <div role="alert" className="at-callout">
          Lịch đã đổi ở thẻ khác.{" "}
          <button
            onClick={() => {
              set(read(key, m.today));
              select(null);
              stale(false);
              warn("");
            }}
          >
            Bỏ sửa và tải lịch mới
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="at-split">
        <div>
          <article className="at-card">
            <div className="at-heading">
              <h3>Lịch thợ · {vi(date)}</h3>
              <b>
                {
                  jobs.filter(
                    (j) => j.day === date && (!filter || j.team === filter),
                  ).length
                }{" "}
                ca
              </b>
            </div>
            {teams
              .filter((t) => !filter || t.id === filter)
              .map((t) => (
                <div key={t.id} className="at-calendar">
                  <h4>
                    {t.name} · {t.skill}
                  </h4>
                  <div>
                    {[8, 10, 13, 15, 16].map((start) => {
                      const job = jobs.find(
                        (j) =>
                          j.day === date &&
                          j.team === t.id &&
                          j.start === start,
                      );
                      const overlap = jobs.some(
                        (j) =>
                          j.day === date &&
                          j.team === t.id &&
                          Math.abs(j.start - start) < 2,
                      );
                      return (
                        <button
                          key={start}
                          aria-pressed={!!job && job.id === edit?.id}
                          disabled={!job && overlap}
                          draggable={!!job && !job.signed && !dirty}
                          onDragStart={(e) =>
                            e.dataTransfer.setData(
                              "application/x-vk-job",
                              job?.id || "",
                            )
                          }
                          onDragOver={(e) => {
                            if (!overlap && !dirty) e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const src = jobs.find(
                              (j) =>
                                j.id ===
                                e.dataTransfer.getData("application/x-vk-job"),
                            );
                            if (src && !overlap && !dirty)
                              open({ ...src, team: t.id, day: date, start });
                          }}
                          onClick={() => {
                            if (job) open(job);
                            else if (edit && !edit.signed)
                              select({ ...edit, team: t.id, day: date, start });
                            else
                              open({
                                id:
                                  "BH-" +
                                  (Math.max(
                                    ...jobs.map((j) => Number(j.id.slice(3))),
                                  ) +
                                    1),
                                name: "",
                                team: t.id,
                                kind: t.id === "C" ? "Bảo hành" : "Lắp đặt",
                                start,
                                day: date,
                                note: "",
                                checks: [false, false, false],
                                signed: false,
                              });
                          }}
                        >
                          <small>{start}h</small>
                          {job ? (
                            <>
                              <b>{job.name}</b>
                              <small>{job.signed ? "Đã ký" : job.id}</small>
                            </>
                          ) : overlap ? (
                            "Bận"
                          ) : (
                            "+ Trống"
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {jobs
                    .filter(
                      (j) =>
                        j.day === date &&
                        j.team === t.id &&
                        ![8, 10, 13, 15, 16].includes(j.start),
                    )
                    .map((j) => (
                      <button key={j.id} onClick={() => open(j)}>
                        {j.start}h · {j.name}
                      </button>
                    ))}
                </div>
              ))}
          </article>
          <details>
            <summary>Tất cả công trình · {jobs.length}</summary>
            {jobs.map((j) => (
              <button className="at-row" key={j.id} onClick={() => open(j)}>
                <span>
                  {j.name} · {j.id}
                </span>
                {vi(j.day)} · {j.start}h
              </button>
            ))}
          </details>
          <details>
            <summary>Lịch sử thay đổi · {board.log.length}</summary>
            {board.log.map((x, i) => (
              <p key={i}>{x}</p>
            ))}
          </details>
        </div>
        <article className="at-card">
          {edit && qr ? (
            <>
              <div className="at-heading">
                <h3>
                  {edit.id} · {edit.signed ? "Đã ký thử" : edit.kind}
                </h3>
                <svg
                  viewBox={"0 0 " + qr.size + " " + qr.size}
                  width={76}
                  height={76}
                  role="img"
                  aria-label={"Mã tra cứu " + edit.id}
                  style={{ background: "white" }}
                >
                  <path d={qr.path} />
                </svg>
              </div>
              <fieldset disabled={edit.signed}>
                <label>
                  Công trình
                  <input
                    value={edit.name}
                    maxLength={80}
                    onChange={(e) => select({ ...edit, name: e.target.value })}
                  />
                </label>
                <div className="at-tools">
                  <label>
                    Loại việc
                    <select
                      value={edit.kind}
                      onChange={(e) =>
                        select({
                          ...edit,
                          kind:
                            e.target.value === "Lắp đặt"
                              ? "Lắp đặt"
                              : "Bảo hành",
                        })
                      }
                    >
                      <option>Lắp đặt</option>
                      <option>Bảo hành</option>
                    </select>
                  </label>
                  <label>
                    Đội
                    <select
                      value={edit.team}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === "A" || value === "B" || value === "C")
                          select({ ...edit, team: value });
                      }}
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Ngày
                    <input
                      type="date"
                      value={edit.day}
                      onChange={(e) => select({ ...edit, day: e.target.value })}
                    />
                  </label>
                  <label>
                    Bắt đầu
                    <select
                      aria-label="Bắt đầu"
                      value={edit.start}
                      onChange={(e) =>
                        select({ ...edit, start: Number(e.target.value) })
                      }
                    >
                      {Array.from({ length: 9 }, (_, i) => (
                        <option value={8 + i} key={i}>
                          {8 + i}h
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {problem && <p role="alert">{problem}</p>}
                {tight && (
                  <p role="status">
                    Hai ca liền nhau. Kiểm tra thời gian di chuyển.
                  </p>
                )}
                <ProjectPhotos albumKey={photoKey(["sales", m.role, m.previewProfile || m.sellerRep || "local", "service", edit.id])} />
                <div className="at-compare">
                  <Artwork
                    src={photo(m.portable, "c-ray-sau")}
                    alt="Ray sau bảo dưỡng"
                  />
                  <Artwork
                    src={photo(m.portable, "c-ray-truoc")}
                    style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
                    alt="Ray trước bảo dưỡng"
                  />
                </div>
                <label>
                  Trước / sau · ảnh minh họa
                  <input
                    type="range"
                    value={split}
                    onChange={(e) => slide(Number(e.target.value))}
                  />
                </label>
                {checklist.map((label, i) => (
                  <label key={label}>
                    <input
                      type="checkbox"
                      checked={edit.checks[i]}
                      onChange={(e) => {
                        const checks: Job["checks"] = [...edit.checks];
                        checks[i] = e.target.checked;
                        select({ ...edit, checks });
                      }}
                    />
                    {label}
                  </label>
                ))}
                <label>
                  Ghi chú
                  <textarea
                    maxLength={300}
                    value={edit.note}
                    onChange={(e) => select({ ...edit, note: e.target.value })}
                  />
                </label>
              </fieldset>
              {edit.signed ? (
                <button onClick={() => add(edit)}>
                  Mở phiếu bảo hành tiếp theo
                </button>
              ) : (
                <div className="at-tools">
                  <button
                    disabled={!!problem || !dirty || changed}
                    className="at-main"
                    onClick={() => write(edit)}
                  >
                    <Save size={16} />
                    Lưu lịch
                  </button>
                  <button
                    disabled={
                      !edit.checks.every(Boolean) ||
                      !!problem ||
                      changed ||
                      !!dirty
                    }
                    onClick={() => write({ ...edit, signed: true })}
                  >
                    <CheckCheck size={16} />
                    Ký thử và khóa
                  </button>
                </div>
              )}
              <button
                onClick={() => {
                  select(null);
                  warn("");
                }}
              >
                {dirty ? "Bỏ thay đổi" : "Đóng phiếu"}
              </button>
            </>
          ) : (
            <>
              <Artwork
                className="at-cover"
                alt=""
                src={photo(m.portable, "c-khungcua")}
              />
              <h3>Chọn một ca để làm việc</h3>
              <p>
                Xem công trình, đối chiếu ảnh, hoàn thành bảng kiểm và lưu trước
                khi ký thử. Mã QR chỉ chứa mã phiếu.
              </p>
            </>
          )}
        </article>
      </div>
    </>
  );
}
