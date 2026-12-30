import { useDesk, Person, Frame } from "./ui";
import { useState } from "react";
import { Editor, GridInput } from "./Editor";
import {
  applicable,
  assign,
  byStep,
  closed,
  display,
  input,
  modes,
  move,
  people,
  possible,
  type Attachment,
  type Job,
  type Field,
} from "./logic/board";
import { downloadFile, stash } from "./store";
export function Files({
  items,
  set,
  many = true,
  accept,
}: {
  items: Attachment[];
  set?: (files: Attachment[]) => void;
  many?: boolean;
  accept?: string;
}) {
  const { uploads, notice } = useDesk();
  return (
    <div className="bp-files">
      {items.map((a) => (
        <div className="bp-line" key={a.id}>
          <button
            type="button"
            onClick={() =>
              downloadFile(a, uploads).catch((e) => notice(e.message))
            }
          >
            {a.name}
          </button>
          {set && (
            <button
              type="button"
              aria-label={"Bỏ " + a.name}
              onClick={() => set(items.filter((t) => t.id !== a.id))}
            >
              ×
            </button>
          )}
        </div>
      ))}
      {set && (
        <input
          type="file"
          accept={accept}
          multiple={many}
          onChange={(e) => {
            const arr = Array.from(e.target.files || []);
            e.target.value = "";
            if (!arr.length) return;
            try {
              if (many && items.length + arr.length > 10)
                throw Error("Tối đa 10 tệp");
              if (
                accept &&
                arr.some((a) => !a.name.toLowerCase().endsWith(accept))
              )
                throw Error("Chọn tệp " + accept);
              set([...(many ? items : []), ...stash(arr, uploads)]);
            } catch (e) {
              notice((e as Error).message);
            }
          }}
        />
      )}
    </div>
  );
}
export function Checks({
  ids,
  set,
  all = people.map((_, i) => i),
}: {
  ids: number[];
  set: (ids: number[]) => void;
  all?: number[];
}) {
  return (
    <div className="bp-line">
      {all.map((i) => (
        <label key={i}>
          <input
            type="checkbox"
            checked={ids.includes(i)}
            onChange={(e) =>
              set(e.target.checked ? [...ids, i] : ids.filter((n) => n !== i))
            }
          />
          {display(i)}
        </label>
      ))}
    </div>
  );
}
export function Fields({
  job,
  fields,
  set,
}: {
  job: Job;
  fields: Field[];
  set: (j: Job) => void;
}) {
  return (
    <div className="bp-form">
      {fields
        .filter((x) => applicable(x, job.data))
        .map((x) => {
          const v = job.data[x.id] || "",
            update = (value: string) =>
              set({ ...job, data: { ...job.data, [x.id]: value } });
          const attrs = {
            value: v,
            onChange: (e: { target: { value: string } }) =>
              update(e.target.value),
          };
          if (x.type === "Tiêu đề") return <h3 key={x.id}>{x.name}</h3>;
          const multi = x.type === "Chọn nhiều";
          return (
            <label key={x.id}>
              {x.name}
              {x.required ? " *" : ""}
              {x.type.toLowerCase().includes("tập tin") ? (
                <Files
                  many={x.type !== "Tập tin"}
                  items={job.files[x.id] || []}
                  set={(a) =>
                    set({ ...job, files: { ...job.files, [x.id]: a } })
                  }
                />
              ) : multi ? (
                <select
                  multiple
                  value={v.split(" | ")}
                  onChange={(e) =>
                    update(
                      Array.from(e.target.selectedOptions)
                        .map((a) => a.value)
                        .join(" | "),
                    )
                  }
                >
                  {x.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : x.type === "Chọn một" ? (
                <select {...attrs}>
                  <option value="">Chọn giá trị</option>
                  {x.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : x.type === "Trình soạn thảo" ? (
                <Editor title={x.name} value={v} set={update} />
              ) : x.type === "Bảng" ? (
                <GridInput value={v} set={update} />
              ) : x.type === "Văn bản đoạn" ? (
                <textarea {...attrs} />
              ) : (
                <input
                  {...attrs}
                  type={
                    x.type === "Ngày"
                      ? "date"
                      : x.type === "Ngày giờ"
                        ? "datetime-local"
                        : "text"
                  }
                />
              )}
              {x.hint && <small>{x.hint}</small>}
            </label>
          );
        })}
    </div>
  );
}
export function Transfer({
  type,
  ids,
  target,
}: {
  type: string;
  ids: string[];
  target?: string;
}) {
  const { flow, jobs, user, save, now } = useDesk();
  const [items, set] = useState(() =>
    jobs
      .filter((j) => ids.includes(j.id))
      .map((j) => {
        const i = flow.stages.indexOf(byStep(flow, j.stage));
        const steps = possible(flow, j).filter((s) =>
          type === "back"
            ? flow.stages.indexOf(s) < i
            : s.id ===
              (target || (type === "fail" ? "failed" : flow.stages[i + 1].id)),
        );
        return {
          j,
          steps,
          to: steps[0]?.id,
          random: Math.random(),
          reason: "",
          owner: -1,
        };
      }),
  );
  if (!items.length || items.length > 10 || items.some((a) => !a.to))
    return (
      <Frame title="Không thể chuyển">
        <p>
          Chỉ chuyển từ 1 đến 10 nhiệm vụ. Kiểm tra thứ tự giai đoạn và quyền
          kéo ngược của cột hiện tại.
        </p>
      </Frame>
    );
  function submit() {
    const t = Date.now();
    save("Đã chuyển " + items.length + " nhiệm vụ", (f) => {
      for (const a of items)
        move(
          f,
          f.tasks.find((j) => j.id === a.j.id)!,
          a.to,
          user,
          t,
          { ...a, data: a.j.data, files: a.j.files },
        );
    });
  }
  return (
    <Frame
      title={type === "fail" ? "Đánh dấu thất bại" : "Chuyển giai đoạn"}
      onSave={submit}
      submit="Xác nhận chuyển"
    >
      {items.map((a, k) => {
        const change = (patch: Partial<typeof a>) =>
          set(items.map((v, i) => (i === k ? { ...a, ...patch } : v)));
        const { to, j } = a,
          s = byStep(flow, to),
          old = byStep(flow, j.stage),
          back = flow.stages.indexOf(s) < flow.stages.indexOf(old);
        const receiver = assign(flow, j, s, a.owner, a.random);
        return (
          <section key={j.id}>
            <h3>{j.title}</h3>
            <p>
              {old.name} → <strong>{s.name}</strong>
            </p>
            {a.steps.length > 1 && (
              <label>
                Trả về
                <select
                  value={to}
                  onChange={(e) =>
                    change({
                      to: e.target.value,
                      owner: -1,
                      j: jobs.find((x) => x.id === j.id)!,
                    })
                  }
                >
                  {a.steps.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!closed(to) && (
              <>
                <p>
                  {s.mode} · {display(receiver)} · {s.hours} giờ{" "}
                  {s.skipSun ? "(bỏ Chủ nhật)" : ""}
                </p>
                {s.mode === modes[0] && (
                  <label>
                    Giao cho
                    <Person
                      value={a.owner}
                      set={(owner) => change({ owner })}
                      ids={s.team}
                    />
                  </label>
                )}
              </>
            )}
            {s.how && <p>{s.how}</p>}
            {to !== "failed" && (
              <Fields
                fields={input(flow, to, back ? "" : j.stage)}
                job={j}
                set={(j) => change({ j })}
              />
            )}
            <label>
              {back || to === "failed" ? "Lý do *" : "Ghi chú"}
              <textarea
                value={a.reason}
                onChange={(e) => change({ reason: e.target.value })}
              />
            </label>
            {to === "failed" && (
              <div className="bp-line">
                {flow.reasons.map((reason) => (
                  <button
                    type="button"
                    key={reason}
                    onClick={() => change({ reason })}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            )}
            {!back &&
              to !== "failed" &&
              old.required &&
              j.todo.some((c) => !c.done) && (
                <p className="bp-err">
                  Cần hoàn thành các công việc bắt buộc trước khi chuyển.
                </p>
              )}
            <small>
              Thời điểm xem {new Date(now).toLocaleTimeString("vi-VN")}
            </small>
          </section>
        );
      })}
    </Frame>
  );
}
