import { useState } from "react";
import { candidates, pool, slotSchema, type Slot } from "./logic/dispatch";
import { Field, read, useDesk } from "./shared";
import type { Job } from "./logic/plan";
import type { ActionProps } from "./RequestPanel";

export function Dispatch({
  jobs,
  run,
  job,
}: { job?: Job } & Pick<ActionProps, "jobs" | "run">) {
  const { b, today } = useDesk();
  const [day, date] = useState(job?.due || today);
  const { teams, skills } = pool(b, day);
  const [hint] = useState(() => {
    const q = new URLSearchParams(
      !job && typeof window !== "undefined" ? window.location.search : "",
    );
    return {
      team: q.get("suggestTeam") || "",
      skill: q.get("suggestSkill") || "",
      person: q.get("suggestPerson") || "",
    };
  });
  const [slot, set] = useState<Slot>(
    job?.slot ?? {
      start: "08:00",
      end: "10:00",
      team: teams.some((g) => g.id === hint.team) ? hint.team : "",
      skill: skills.includes(hint.skill) ? hint.skill : "",
    },
  );
  const valid = day >= today && slotSchema.safeParse(slot).success;
  const list = valid
    ? candidates(b, jobs, day, slot, job?.id).filter((p) => p.id !== job?.owner)
    : [];
  const available = list.filter((p) => !p.reason),
    blocked = list.filter((p) => p.reason);
  const team = teams.find((g) => g.id === slot.team);
  const suggested = available.find(
    (p) =>
      p.id === hint.person &&
      (!hint.skill || slot.skill === hint.skill) &&
      (!hint.team || slot.team === hint.team),
  );
  return (
    <form
      className="wf-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget),
          owner = read(data, "owner");
        if (job)
          run({
            kind: "reassign",
            id: job.id,
            owner,
            reason: read(data, "reason"),
          });
        else
          run({
            kind: "job",
            title: read(data, "title"),
            project: read(data, "project"),
            due: day,
            slot,
            owner,
            repeat: "none",
            watcher: "",
            source: "",
          });
      }}
    >
      {!job ? (
        <>
          <Field label="Công việc">
            <input
              required
              name="title"
              maxLength={96}
              placeholder="Ví dụ khảo sát kích thước cửa"
            />
          </Field>
          <Field label="Dự án / công trình">
            <input
              required
              name="project"
              maxLength={96}
              placeholder="Tên hoặc mã công trình"
            />
          </Field>
          <Field label="Ngày thực hiện">
            <input
              required
              type="date"
              min={today}
              value={day}
              onChange={(e) => date(e.target.value)}
            />
          </Field>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2,minmax(0,1fr))",
              gap: 10,
            }}
          >
            <Field label="Bắt đầu">
              <input
                required
                type="time"
                value={slot.start}
                onChange={(e) => set({ ...slot, start: e.target.value })}
              />
            </Field>
            <Field label="Kết thúc">
              <input
                required
                type="time"
                value={slot.end}
                onChange={(e) => set({ ...slot, end: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Nhóm công ty">
            <select
              value={slot.team}
              onChange={(e) => set({ ...slot, team: e.target.value })}
            >
              <option value="">Tất cả nhóm</option>
              {teams.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kỹ năng cần đạt">
            <select
              value={slot.skill}
              onChange={(e) => set({ ...slot, skill: e.target.value })}
            >
              <option value="">Không yêu cầu</option>
              {skills.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </>
      ) : (
        <p>
          {team?.name || "Tất cả nhóm"} · Giữ nguyên khung giờ và yêu cầu của
          việc.
        </p>
      )}
      <div className="w3-callout" role="status">
        {hint.person && (
          <p>
            {suggested
              ? "Đề xuất từ Nhân sự · " + suggested.name
              : "Người được gợi ý không đáp ứng bộ lọc hoặc khung giờ. Kiểm tra lại trước khi giao."}
          </p>
        )}
        {hint.team && hint.team !== slot.team && (
          <p>Nhóm đang chọn khác nhóm đề xuất. Kiểm tra lại nhóm nhận việc.</p>
        )}
        {!valid ? (
          <p>
            Chọn ngày từ hôm nay và giờ kết thúc sau giờ bắt đầu trong ngày.
          </p>
        ) : (
          <>
            <b>
              {available.length} người phù hợp · {blocked.length} không phù hợp
            </b>
            <p>
              Đối chiếu kỹ năng và các việc điều phối có giờ chưa hoàn tất trong
              Workflow.
            </p>
            {blocked.length > 0 && (
              <details>
                <summary>Xem lý do</summary>
                {blocked.map((p) => (
                  <p key={p.id}>
                    {p.name} · {p.reason}
                  </p>
                ))}
              </details>
            )}
          </>
        )}
      </div>
      <Field label={job ? "Người thay thế" : "Người nhận việc"}>
        <select
          required
          name="owner"
          defaultValue={suggested?.id ?? ""}
          key={JSON.stringify([day, slot])}
        >
          <option value="" disabled>
            Chọn nhân sự
          </option>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.id}
            </option>
          ))}
        </select>
      </Field>
      {job && (
        <Field label="Lý do thay người">
          <input name="reason" required maxLength={120} />
        </Field>
      )}
      <button className="ts-btn ts-main" disabled={!available.length}>
        {job ? "Xác nhận đổi người" : "Giao việc"}
      </button>
    </form>
  );
}
