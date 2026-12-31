import { useState } from "react";
import { Sparkles } from "lucide-react";
import { allocate, reservations, clock, days, hours, estimate } from "./mail";
import { Heading, Tabs, Grip, Drop, Select, useStudio } from "./kit";
import { prepare, tick, experiment } from "./queue";
import { allowed, members } from "../../../scripts/marketing-v10/suite";
import type { StudioData } from "./domain";
import { brands, safeUrl } from "./templates";
type BriefDraft = {
  title: string;
  brand: string;
  goal: string;
  kind: string;
  group: string;
  except: string;
  template: string;
  subject: string;
  alt: string;
  pre: string;
  hour: number;
  day: number;
  start: number;
  end: number;
  rate: number;
  cap: number;
  count: number;
};
const drafts = new Map<string, BriefDraft>();
export function Schedule() {
  const { s, go, rows, notify, save, marketing, user } = useStudio();
  const [draft] = useState(() => drafts.get(user));
  const [step, to] = useState(3),
    [hour, h] = useState(draft?.hour ?? 20),
    [day, d] = useState(draft?.day ?? 2),
    [start, a] = useState(draft?.start ?? 8),
    [end, z] = useState(draft?.end ?? 21),
    [rate, r] = useState(draft?.rate ?? 1200),
    [cap, limit] = useState(draft?.cap ?? 2),
    [count, num] = useState(draft?.count ?? 4200);
  const [title, t] = useState(draft?.title ?? "Ra mắt hệ cửa GERTIO"),
    [brand, b] = useState(draft?.brand ?? "GERTIO"),
    [goal, g] = useState(draft?.goal ?? "Đặt khảo sát"),
    [kind, k] = useState(draft?.kind ?? "Quảng cáo"),
    [group, set] = useState(draft?.group ?? "Tệp giả định"),
    [except, skip] = useState(draft?.except ?? "Không loại nhóm"),
    [template, selectTemplate] = useState(draft?.template ?? "Chưa chọn mẫu"),
    [subject, sub] = useState(draft?.subject ?? "[QC] Khám phá GERTIO"),
    [alt, other] = useState(draft?.alt ?? "[QC] Hẹn khảo sát"),
    [pre, head] = useState(draft?.pre ?? "");
  const groups = new Map(Object.entries(s.groups));
  for (const g of marketing?.groups ?? [])
    groups.set(
      "Nhóm khách · " + g.name + " · " + g.id,
      members(rows, g).map((x) => x.contactId),
    );
  const audience = (include: string, exclude: string) => {
    const target = new Set(groups.get(include)),
      omit = new Set(groups.get(exclude));
    const seen = new Set<string>(),
      ids = new Set<string>();
    let total = 0;
    for (const x of rows) {
      if (
        (include !== "Tất cả liên hệ" && !target.has(x.contactId)) ||
        omit.has(x.contactId)
      )
        continue;
      total++;
      if (
        !marketing ||
        !x.intake ||
        !allowed(marketing, x, "Email") ||
        (s.unsub.includes(x.contactId) && !marketing.grants[x.contactId]?.Email)
      )
        continue;
      const email = x.intake.email.trim().toLowerCase();
      if (!seen.has(email)) {
        seen.add(email);
        ids.add(x.contactId);
      }
    }
    return { ids, total };
  };
  const eligible = audience(group, except);
  const n = group === "Tệp giả định" ? count : eligible.ids.size;
  function checkRecipients(x: StudioData["schedules"][number]) {
    if (x.brief?.group === "Tệp giả định") return;
    if (!x.audience || !x.brief)
      throw Error("Cần lập lại kế hoạch cũ để kiểm tra quyền nhận.");
    const now = audience(x.brief.group, x.brief.except).ids;
    if (now.size !== x.audience.length || x.audience.some((id) => !now.has(id)))
      throw Error(
        "Danh sách hoặc quyền nhận đã thay đổi. Dừng và lập lại kế hoạch.",
      );
  }
  const occupied = reservations(s.schedules);
  const reserve = (i: number, j: number) => occupied.get(i * 24 + j) ?? 0;
  const valid = (i: number, j: number) =>
    j >= start && j < end && reserve(i, j) < rate;
  const validCount = Number.isSafeInteger(n) && n > 0 && n <= 12000;
  const slots =
    valid(day, hour) && validCount
      ? allocate({ day, hour, count: n, start, end, speed: rate }, occupied)
      : [];
  const last = slots.at(-1);
  const finish = last
    ? last.slot * 60 +
      Math.ceil((60 * (last.count + (occupied.get(last.slot) ?? 0))) / rate)
    : 0;
  const p = last
    ? {
        minutes: finish - (day * 24 + hour) * 60,
        speed: rate - reserve(day, hour),
        defer: slots
          .filter((x) => x.slot >= 24 * (day + 1))
          .reduce((sum, x) => sum + x.count, 0),
        extraDays: Math.floor(finish / 1440) - day,
        done: clock(finish),
        bars: slots.map((x) => ({
          hour: x.slot % 24,
          count: x.count,
          later: x.slot >= 24 * (day + 1),
        })),
      }
    : null;
  const pct = estimate(day, hour);
  function choose(i: number, j: number) {
    if (!valid(i, j))
      return notify(
        "Ngoài khung " +
          clock(start * 60) +
          " – " +
          clock(end * 60) +
          " hoặc hết hạn mức tên miền.",
      );
    d(i);
    h(j);
  }
  function best() {
    const slot = days
      .flatMap((_, i) => hours.map((j) => ({ i, j, value: estimate(i, j) })))
      .filter((x) => valid(x.i, x.j) && !reserve(x.i, x.j))
      .sort((x, y) => y.value - x.value)[0];
    if (slot) choose(slot.i, slot.j);
    else notify("Không có ô trống trong khung.");
  }
  const checks: [string, boolean][] = [
    ["Tên và mục tiêu", !!title.trim() && !!goal.trim()],
    [
      validCount ? "Người nhận hợp lệ" : "Cần từ 1 đến 12.000 người nhận",
      validCount,
    ],
    ["Mẫu đúng thương hiệu", s.docs[template]?.brand === brand],
    [
      "Hai tiêu đề hợp lệ",
      [subject, alt].every(
        (x) => x.trim() && (kind !== "Quảng cáo" || /^\[(QC|AD)\]/.test(x)),
      ),
    ],
    ["Đúng khung và còn hạn mức", !!p],
    [
      "Không còn chỗ trống […]",
      !!s.docs[template] &&
        !/\[(?:\.\.\.|…)\]/.test(
          JSON.stringify(s.docs[template]) + subject + alt + pre,
        ),
    ],
    [
      "Nút bấm có đường dẫn HTTPS",
      !!s.docs[template] &&
        s.docs[template].blocks
          .filter((b) => b.kind === "Nút bấm")
          .every((b) => !!safeUrl(b.url)),
    ],
    [
      "Có chân trang",
      !!s.docs[template]?.blocks.some(
        (b) => b.kind === "Chân trang" && b.text.trim(),
      ),
    ],
    ["SPF, DKIM, DMARC và hủy nhận một chạm", false],
    ["Phê duyệt và kênh thật", false],
  ];
  const selected = s.docs[template];
  const trial = s.trial;
  const summary = trial && experiment(trial, new Set(), trial.nextAt);
  const choices = Object.keys(s.docs).filter(
    (key) => s.docs[key].type === "email" && s.docs[key].brand === brand,
  );
  return (
    <>
      <Heading
        title="Chiến dịch email theo khung giờ"
        sub="Giờ Việt Nam · Kế hoạch thử nghiệm, không gửi ra ngoài"
      >
        <button onClick={() => go("email")}>Mở Email Marketing</button>
      </Heading>
      <Tabs
        items={[
          "1  Mục tiêu",
          "2  Người nhận",
          "3  Nội dung",
          "4  Khung giờ",
          "5  Kiểm tra",
          "6  Theo dõi",
        ]}
        value={step}
        on={to}
      />
      {step === 0 && (
        <div className="vpanel vstack">
          <label>
            Tên chiến dịch
            <input value={title} onChange={(e) => t(e.target.value)} />
          </label>
          <label>
            Thương hiệu
            <Select
              label="Thương hiệu"
              value={brand}
              items={Object.keys(brands)}
              on={(v) => {
                b(v);
                selectTemplate("Chưa chọn mẫu");
              }}
            />
          </label>
          <label>
            Mục tiêu
            <input value={goal} onChange={(e) => g(e.target.value)} />
          </label>
          <Select
            value={kind}
            items={["Quảng cáo", "Giao dịch"]}
            on={k}
            label="Loại email"
          />
        </div>
      )}
      {step === 1 && (
        <div className="vpanel vstack">
          <h3>{n.toLocaleString("vi")} người nhận</h3>
          <Select
            on={set}
            value={group}
            items={["Tệp giả định", "Tất cả liên hệ", ...groups.keys()]}
            label="Nhóm nhận"
          />
          {group === "Tệp giả định" ? (
            <label>
              Quy mô thử (tối đa 12.000)
              <input
                type="number"
                min="1"
                max="12000"
                value={count}
                onChange={(e) => num(+e.target.value)}
              />
            </label>
          ) : (
            <>
              <Select
                on={skip}
                value={except}
                items={["Không loại nhóm", ...groups.keys()]}
                label="Loại trừ"
              />
              <small>
                Loại {eligible.total - n} dòng trùng, thiếu bằng chứng, sai
                email hoặc đã hủy nhận.
              </small>
            </>
          )}
        </div>
      )}
      {step === 2 && (
        <div className="vpanel vstack">
          <button
            onClick={() => {
              drafts.set(user, {
                title,
                brand,
                goal,
                kind,
                group,
                except,
                template,
                subject,
                alt,
                pre,
                hour,
                day,
                start,
                end,
                rate,
                cap,
                count,
              });
              go("email-library");
            }}
          >
            Mở trình dựng mẫu
          </button>
          <select
            value={template}
            onChange={(e) => selectTemplate(e.target.value)}
            aria-label="Mẫu email"
          >
            <option>Chưa chọn mẫu</option>
            {choices.map((id) => (
              <option key={id} value={id}>
                {s.docs[id].title}
              </option>
            ))}
          </select>
          <label>
            Tiêu đề A
            <input value={subject} onChange={(e) => sub(e.target.value)} />
          </label>
          <label>
            Tiêu đề B
            <input value={alt} onChange={(e) => other(e.target.value)} />
          </label>
          <label>
            Chữ xem trước
            <input value={pre} onChange={(e) => head(e.target.value)} />
          </label>
        </div>
      )}
      {step === 3 && (
        <div className="vsplit">
          <div className="vpanel vstack">
            <Heading
              title="Bản đồ giờ gửi"
              sub="Tỷ lệ mở ước tính · Chưa đủ 500 lượt gửi mỗi ô"
            />
            <div className="vslot vrow">
              <Grip id="email:campaign" label={title} />
              <strong>{title}</strong>
              <small>{n.toLocaleString("vi")} người</small>
              <button onClick={best}>
                <Sparkles size={16} />
                Giờ tốt nhất
              </button>
            </div>
            <div className="vscroll">
              <div className="vheat">
                <span />
                {days.map((x) => (
                  <b key={x}>{x}</b>
                ))}
                {hours.map((j) => (
                  <div style={{ display: "contents" }} key={j}>
                    <b>{clock(j * 60)}</b>
                    {days.map((v, i) => (
                      <Drop
                        kind="email"
                        key={i}
                        invalid={!valid(i, j)}
                        label={v + " " + j + " giờ"}
                        onDrop={() => choose(i, j)}
                      >
                        <button
                          aria-label={v + " " + j + " giờ"}
                          style={{
                            backgroundColor:
                              "rgba(27,108,221," + estimate(i, j) / 46 + ")",
                            color: estimate(i, j) > 23 ? "white" : undefined,
                          }}
                          aria-pressed={i === day && j === hour}
                          onClick={() => choose(i, j)}
                        >
                          {reserve(i, j) >= rate ? "Đầy" : estimate(i, j) + "%"}
                        </button>
                      </Drop>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="vpanel vstack">
            <h3>Quy tắc gửi</h3>
            <div className="vrow">
              <label>
                Mở
                <select value={start} onChange={(e) => a(+e.target.value)}>
                  {Array.from({ length: end }, (_, i) => (
                    <option key={i} value={i}>
                      {clock(i * 60)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Đóng
                <select value={end} onChange={(e) => z(+e.target.value)}>
                  {Array.from({ length: 24 - start }, (_, i) => (
                    <option key={i} value={i + start + 1}>
                      {i + start === 23 ? "24:00" : clock((i + start + 1) * 60)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {rate.toLocaleString("vi")} email / giờ
              <input
                aria-label="Email mỗi giờ"
                type="range"
                min="100"
                max="5000"
                step="100"
                value={rate}
                onChange={(e) => r(+e.target.value)}
              />
            </label>
            <label>
              {cap} email / người / 24 giờ
              <input
                aria-label="Giới hạn 24 giờ"
                type="range"
                min="1"
                max="3"
                value={cap}
                onChange={(e) => limit(+e.target.value)}
              />
            </label>
            {p ? (
              <>
                <h3>
                  {days[day]} · {clock(hour * 60)} → {p.done}
                  {p.extraDays ? " (+" + p.extraDays + " ngày)" : ""}
                </h3>
                <small>
                  {p.minutes} phút · Giờ đầu còn {p.speed} chỗ · {pct}% ước tính
                  mở ({Math.round((n * pct) / 100)} người)
                </small>
                <div className="vbars">
                  {p.bars.map((x, i) => (
                    <span
                      key={i}
                      style={{
                        height: Math.max(3, (x.count / rate) * 100) + "%",
                        background: x.later ? "#cd5c19" : undefined,
                      }}
                      title={x.count + " email"}
                    >
                      {p.bars.length < 9 && <small>{x.hour}h</small>}
                    </span>
                  ))}
                </div>
                {p.defer > 0 ? (
                  <mark>
                    Dời {p.defer.toLocaleString("vi")} email sang các ngày tiếp
                    theo.
                  </mark>
                ) : (
                  <b>Trong khung giờ</b>
                )}
              </>
            ) : (
              <mark>Kiểm tra số người, khung giờ và hạn mức còn lại.</mark>
            )}
          </div>
        </div>
      )}
      {step === 4 && (
        <div className="vpanel vstack">
          {checks.map(([name, ok]) => (
            <div className="vrow" key={name}>
              <strong>{ok ? "✓" : "○"}</strong>
              {name}
            </div>
          ))}
          <button
            disabled={
              !p ||
              n > 12000 ||
              !title.trim() ||
              s.schedules.some(
                (x) => x.title === title && x.status !== "Đã dừng",
              )
            }
            onClick={async () => {
              if (
                p &&
                (await save(
                  "email",
                  "Lưu kế hoạch giờ gửi",
                  (x) =>
                    x.schedules.push({
                      id: crypto.randomUUID(),
                      title,
                      day,
                      hour,
                      count: n,
                      speed: rate,
                      slots,
                      audience:
                        group === "Tệp giả định"
                          ? undefined
                          : [...eligible.ids],
                      brief: {
                        goal,
                        brand,
                        kind,
                        subject,
                        alt,
                        pre,
                        group,
                        except,
                        content: selected,
                      },
                      cap,
                      start,
                      end,
                      status: "Chờ kiểm tra",
                    }),
                  false,
                ))
              ) {
                drafts.delete(user);
                to(5);
              }
            }}
          >
            Lưu kế hoạch thử
          </button>
          <button disabled>Gửi thật chưa kích hoạt</button>
        </div>
      )}
      {step === 5 && (
        <div className="vpanel vstack">
          <h3>Nhịp gửi theo giờ</h3>
          <small>
            Chưa có biên nhận gửi, tới nơi, mở, nhấp, Lead, hủy nhận hoặc hỏng
            từ nhà cung cấp.
          </small>
          {trial && summary && (
            <div className="vslot vstack">
              <b>
                Hàng đợi thử ·{" "}
                {trial.stopped
                  ? "Đã dừng"
                  : trial.jobs.every((j) => j.state !== "waiting")
                    ? "Hoàn tất trên máy"
                    : "Đang thử"}
              </b>
              <div>
                {trial.jobs.length} mẫu · {trial.receipts.length} biên nhận giả
                định · {trial.stats.bounce} hỏng ·{" "}
                {trial.jobs.filter((j) => j.state === "waiting").length} chờ
              </div>
              <small>
                A/B · {summary.a} bản A · {summary.b} bản B · {summary.winner}
                {summary.tie ? " · Chưa có chênh lệch nhấp" : ""}
              </small>
              <div className="vrow">
                {[
                  ...new Set(
                    trial.receipts.map((r) =>
                      new Date(r.at + 7 * 3600000).toISOString().slice(0, 13),
                    ),
                  ),
                ]
                  .slice(-12)
                  .map((key) => (
                    <small key={key}>
                      {key.slice(5).replace("T", " ")}h ·{" "}
                      {
                        trial.receipts.filter((r) =>
                          new Date(r.at + 7 * 3600000)
                            .toISOString()
                            .startsWith(key),
                        ).length
                      }
                    </small>
                  ))}
              </div>
              {!trial.stopped &&
                trial.jobs.some((j) => j.state === "waiting") && (
                  <button
                    onClick={() =>
                      save(
                        "email",
                        "Chạy thử thêm một giờ",
                        (next) => {
                          const active = next.schedules.find(
                            (x) => x.id === next.trial?.id,
                          );
                          if (!active || !next.trial)
                            throw Error("Không tìm thấy kế hoạch.");
                          checkRecipients(active);
                          tick(
                            next.trial,
                            next.trial.nextAt + 3600000 - 1,
                            5000,
                          );
                        },
                        false,
                      )
                    }
                  >
                    Chạy thử thêm 1 giờ
                  </button>
                )}
            </div>
          )}
          {!s.schedules.length && (
            <p>Chưa có lịch. Lưu kế hoạch tại bước Kiểm tra.</p>
          )}
          {s.schedules.map((x, i) => (
            <div className="vrow" key={x.id}>
              <strong>{x.title}</strong>
              {trial?.id === x.id ? (
                <small>Đợt hiện tại · {trial.receipts.length} biên nhận</small>
              ) : (
                x.lastTrial && (
                  <small>
                    Lần thử trước · {x.lastTrial.accepted} biên nhận ·{" "}
                    {x.lastTrial.blocked} bị chặn · {x.lastTrial.failed} lỗi
                  </small>
                )
              )}
              {days[x.day]} · {x.hour}h · {x.count} người · {x.status}
              {x.brief && (
                <details>
                  <summary>Chi tiết kế hoạch</summary>
                  <p>
                    {x.brief.brand} · {x.brief.goal} · {x.brief.kind}
                  </p>
                  <p>
                    {x.brief.group} · {x.brief.except}
                  </p>
                  <p>A · {x.brief.subject}</p>
                  <p>B · {x.brief.alt}</p>
                  <p>{x.brief.pre}</p>
                  <small>
                    {x.brief.content?.title || "Chưa chọn mẫu"} · {x.speed}{" "}
                    thư/giờ · {x.cap} thư/người trong 24 giờ
                  </small>
                </details>
              )}
              {x.status !== "Đã dừng" && trial?.id !== x.id && (
                <button
                  disabled={
                    !!trial &&
                    !trial.stopped &&
                    trial.jobs.some((j) => j.state === "waiting")
                  }
                  onClick={() =>
                    save(
                      "email",
                      "Mở hàng đợi thử",
                      (next) => {
                        checkRecipients(x);
                        const previous = next.trial;
                        const last = next.schedules.find(
                          (v) => v.id === previous?.id,
                        );
                        if (last && previous)
                          last.lastTrial = {
                            accepted: previous.receipts.length,
                            blocked: previous.jobs.filter(
                              (j) => j.state === "blocked",
                            ).length,
                            failed: previous.jobs.filter(
                              (j) => j.state === "failed",
                            ).length,
                          };
                        next.trial = prepare(
                          x.id,
                          x.count,
                          x.speed,
                          x.cap,
                          x.start,
                          x.end,
                          Date.UTC(2026, 11, 28 + x.day, x.hour - 7),
                        );
                        if (x.slots) {
                          let offset = 0;
                          for (const { slot, count } of x.slots) {
                            const when = Date.UTC(2026, 11, 28, slot - 7);
                            for (let k = 0; k < count; k++)
                              next.trial.jobs[offset++].due = when;
                          }
                        }
                      },
                      false,
                    )
                  }
                >
                  Thử bằng địa chỉ giả
                </button>
              )}
              {x.status !== "Đã dừng" && (
                <button
                  onClick={() =>
                    save(
                      "email",
                      "Dừng khẩn cấp",
                      (next) => {
                        next.schedules[i].status = "Đã dừng";
                        if (next.trial?.id === x.id) next.trial.stopped = true;
                      },
                      false,
                    )
                  }
                >
                  Dừng khẩn cấp
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="vrow">
        {step > 0 && <button onClick={() => to(step - 1)}>← Quay lại</button>}
        {step < 5 && (
          <button className="vprimary" onClick={() => to(step + 1)}>
            Tiếp tục →
          </button>
        )}
      </div>
    </>
  );
}
