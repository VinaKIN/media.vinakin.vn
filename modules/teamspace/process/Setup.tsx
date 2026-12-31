import { useState } from "react";
import {
  byStep,
  display,
  people,
  must,
  newFlow,
  step,
  fold,
} from "./logic/board";
import {
  type Popup,
  useDesk,
  Frame,
  Face,
  processMenu,
  stepMenu,
  tabs,
  time,
} from "./ui";
import { uid } from "./store";
import { Files } from "./Inputs";
import { FieldEditor, Stage, Filter, lines } from "./Settings";
import { Reports, metrics } from "./Reports";
export function Setup({ popup }: { popup: Popup }) {
  const { type, id } = popup;
  const { flow: f, book, go, save, manager, query } = useDesk();
  const create = ["newFlow", "sample", "copyFlow"].includes(type);
  const [text, edit] = useState(
    (
      {
        rename: f.name,
        copyFlow: f.name + " · Bản sao",
        labels: f.labels.join("\n"),
        reasons: f.reasons.join("\n"),
      } as Record<string, string>
    )[type] || "",
  );
  const [v, set] = useState(f);
  const [term, find] = useState("");
  const targets = book.flows.filter(
    (t) => !t.removed && t.id !== f.id && !t.closed,
  );
  const [dest] = useState(() => uid().slice(0, 8));
  if (type === "filter") return <Filter />;
  if (type === "field") return <FieldEditor id={id} />;
  if (type === "team")
    return (
      <Frame title={byStep(f, id!).name}>
        {byStep(f, id!).team.map((i) => (
          <p key={i}>
            <Face id={i} /> {display(i)} · {people[i].team}
          </p>
        ))}
      </Frame>
    );
  if (type === "help")
    return (
      <Frame title={f.name}>
        <p>
          {f.guide ||
            "Mở nhiệm vụ để phân công, bổ sung tài liệu và chuyển bước. Có thể kéo thẻ sang cột kế tiếp. Màu đỏ báo quá hạn, màu vàng báo gần đến hạn."}
        </p>
        {f.stages.map((s) => (
          <p key={s.id}>
            <b>{s.name}</b> ·{" "}
            {s.hours ? s.hours + " giờ · " + s.mode : "Kết thúc"} {s.how}
          </p>
        ))}
      </Frame>
    );
  if (
    (stepMenu.some((a) => a[0] === type) && type !== "hook") ||
    type === "add"
  )
    return <Stage popup={popup} />;
  const title =
    processMenu
      .flatMap((a) => [a, ...(a[2] || [])])
      .find((a) => a[0] === type)?.[1] ||
    (
      {
        newFlow: "Tạo quy trình",
        sample: "Tạo từ mẫu CABIN TẮM",
        template: "Mẫu in DOCX",
        removeField: "Xóa trường",
        metrics: "Chỉ số trên Dashboard",
      } as Record<string, string>
    )[type] ||
    "Cài đặt";
  if (["audit", "trace", "hookLog"].includes(type)) {
    const log = (type === "audit" ? f.log : f.events || []).filter(
      (l) => fold(l.what).includes(fold(term)) && (!id || l.what.includes(id)),
    );
    return (
      <Frame title={title}>
        <input
          type="search"
          placeholder="Tìm trong lịch sử"
          value={term}
          onChange={(e) => find(e.target.value)}
        />
        {type !== "audit" && (
          <p>Sự kiện kiểm thử trên máy, chưa gửi ra ngoài.</p>
        )}
        {log.map((l, i) => (
          <p key={i}>
            {l.what}
            <br />
            <small>
              {time(l.at)} · {display(l.by)}
            </small>
          </p>
        ))}
        {!log.length && <p>Chưa có sự kiện phù hợp.</p>}
      </Frame>
    );
  }
  const name = type === "closeFlow" && f.closed ? "Mở lại quy trình" : title;
  const key = (id || "") + "|";
  const checks = {
    printing: ["showFiles", "Hiện tài liệu khi in"],
    admin: ["showIds", "Hiển thị mã nhiệm vụ trên bảng"],
    grant: ["allowImport", "Cho quản lý nhập Excel và JSON"],
  } as const;
  const check = checks[type as keyof typeof checks];
  return (
    <Frame
      title={name}
      onSave={
        manager
          ? () =>
              save(
                name,
                (flow, state) => {
                  if (create) {
                    must(
                      text.trim() &&
                        !state.flows.some(
                          (t) => !t.removed && fold(t.name) === fold(text),
                        ),
                      "Tên trống hoặc đã được sử dụng",
                    );
                    const destFlow = newFlow(dest, text.trim());
                    if (type === "newFlow") {
                      destFlow.fields = [];
                      destFlow.stages = [
                        step("start", "Tiếp nhận"),
                        step("handle", "Xử lý"),
                        ...destFlow.stages.slice(-2),
                      ];
                    }
                    if (type === "copyFlow")
                      Object.assign(destFlow, {
                        fields: flow.fields,
                        stages: flow.stages,
                        labels: flow.labels,
                        reasons: flow.reasons,
                        guide: flow.guide,
                      });
                    state.flows.push(destFlow);
                  } else if (type === "removeFlow") {
                    must(text === flow.name, "Nhập đúng tên quy trình");
                    flow.removed = true;
                  } else if (type === "removeField") {
                    must(
                      !flow.tasks.some(
                        (j) => j.data[id!] || j.files[id!]?.length,
                      ) &&
                        !flow.fields.some((x) => x.when === id) &&
                        !flow.stages.some((s) =>
                          s.rules.some((r) => r.field === id),
                        ),
                      "Trường đã được sử dụng",
                    );
                    flow.fields = flow.fields.filter((x) => x.id !== id);
                  } else if (type === "closeFlow") flow.closed = !flow.closed;
                  else if (type === "rename") {
                    must(
                      !state.flows.some(
                        (t) =>
                          t.id !== flow.id &&
                          !t.removed &&
                          fold(t.name) === fold(text),
                      ),
                      "Tên đã được sử dụng",
                    );
                    flow.name = text.trim();
                    flow.guide = v.guide;
                  } else if (type === "labels" || type === "reasons")
                    flow[type] = lines(text);
                  else if (type === "forward") flow.forward = v.forward;
                  else if (type === "template") flow.templates = v.templates;
                  else if (type === "hook") flow.hooks = v.hooks;
                  else if (type === "metrics") {
                    must(v.metrics?.length, "Chọn ít nhất một biểu đồ");
                    flow.metrics = v.metrics;
                  } else if (check) flow[check[0]] = v[check[0]];
                  else throw Error("Kiểm tra lại thao tác");
                },
                create || type === "removeFlow"
                  ? () => {
                      const clear = Object.fromEntries(
                        Array.from(query.keys())
                          .filter((k) => !["studio", "role"].includes(k))
                          .map((k) => [k, ""]),
                      );
                      go({
                        ...clear,
                        process: create ? dest : "",
                        pane: "board",
                      });
                    }
                  : undefined,
              )
          : undefined
      }
    >
      {(create || type === "rename") && (
        <label>
          Tên quy trình
          <input value={text} onChange={(e) => edit(e.target.value)} />
        </label>
      )}
      {create && <p>Khởi tạo sổ trống, không sao chép nhiệm vụ và tệp.</p>}
      {type === "rename" && (
        <label>
          Hướng dẫn
          <textarea
            value={v.guide}
            onChange={(e) => set({ ...v, guide: e.target.value })}
          />
        </label>
      )}
      {type === "removeFlow" && (
        <label>
          Nhập {f.name} để gỡ quy trình khỏi bản thử
          <input value={text} onChange={(e) => edit(e.target.value)} />
        </label>
      )}
      {type === "removeField" && (
        <p>Xóa {f.fields.find((x) => x.id === id)?.name} khỏi cấu hình?</p>
      )}
      {type === "closeFlow" && (
        <p>
          {f.name} ·{" "}
          {f.closed
            ? "Cho phép tiếp tục làm việc."
            : "Các phiếu sẽ chuyển sang chế độ chỉ đọc."}
        </p>
      )}
      {["labels", "reasons"].includes(type) && (
        <label>
          Mỗi dòng một giá trị
          <textarea
            rows={6}
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
      )}
      {type === "forward" && (
        <>
          {!targets.length && <p>Hãy tạo thêm quy trình để chọn điểm đến.</p>}
          {targets.map((t) => (
            <label key={t.id}>
              <input
                type="checkbox"
                checked={v.forward.includes(t.id)}
                onChange={(e) =>
                  set({
                    ...v,
                    forward: e.target.checked
                      ? [...v.forward, t.id]
                      : v.forward.filter((k) => k !== t.id),
                  })
                }
              />
              {t.name}
            </label>
          ))}
        </>
      )}
      {type === "template" && (
        <Files
          accept=".docx"
          items={v.templates}
          set={(templates) => set({ ...v, templates })}
        />
      )}
      {type === "hook" && (
        <>
          <p>Ghi sự kiện tại trình duyệt để kiểm tra. Chưa kết nối máy chủ.</p>
          {["all", "move"].map((k, i) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={v.hooks.includes(key + k)}
                onChange={(e) =>
                  set({
                    ...v,
                    hooks: e.target.checked
                      ? [...v.hooks, key + k]
                      : v.hooks.filter((y) => y !== key + k),
                  })
                }
              />
              {i ? "Chuyển giai đoạn" : "Mọi thay đổi"} ·{" "}
              {id ? byStep(f, id).name : f.name}
            </label>
          ))}
        </>
      )}
      {type === "metrics" &&
        metrics.map((m) => (
          <label key={m}>
            <input
              type="checkbox"
              checked={(v.metrics || metrics).includes(m)}
              onChange={(e) =>
                set({
                  ...v,
                  metrics: e.target.checked
                    ? [...(v.metrics || metrics), m]
                    : (v.metrics || metrics).filter((y) => y !== m),
                })
              }
            />
            {m}
          </label>
        ))}
      {check && (
        <label>
          <input
            type="checkbox"
            checked={v[check[0]]}
            onChange={(e) => set({ ...v, [check[0]]: e.target.checked })}
          />
          {check[1]}
        </label>
      )}
    </Frame>
  );
}
export function MorePages() {
  const { flow: f, pane, open, manager, jobs, go } = useDesk();
  const edit = manager && !f.closed;
  if (pane === "reports") return <Reports />;
  return (
    <div className="bp-page">
      <h2>{tabs[pane]}</h2>
      {pane === "fields" && (
        <>
          {edit && (
            <div className="bp-line">
              <button className="primary" onClick={() => open("field")}>
                Thêm trường
              </button>
              <button onClick={() => open("fieldExcel")}>Nhập Excel</button>
              <button onClick={() => open("schema")}>Xuất Excel</button>
            </div>
          )}
          <div className="bp-grid">
            <table>
              <thead>
                <tr>
                  {[
                    "Tên trường",
                    "Loại dữ liệu",
                    "Giai đoạn",
                    "Hướng",
                    "Bắt buộc",
                    "Thao tác",
                  ].map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {f.fields.map((x) => (
                  <tr key={x.id}>
                    <td>{x.name}</td>
                    <td>{x.type}</td>
                    <td>{byStep(f, x.step)?.name || "Khi nhập mới"}</td>
                    <td>{x.out ? "Đầu ra" : "Đầu vào"}</td>
                    <td>{x.required ? "Có" : "Không"}</td>
                    <td>
                      {edit && (
                        <>
                          <button onClick={() => open("field", x.id)}>
                            Sửa
                          </button>
                          <button onClick={() => open("removeField", x.id)}>
                            Xóa
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {pane === "print" && (
        <>
          <p>
            Tải lên và lưu mẫu Word tại máy. In phiếu trực tiếp trong chi tiết
            nhiệm vụ. Chưa trộn trường DOCX.
          </p>
          {edit && (
            <button onClick={() => open("template")}>Quản lý mẫu in</button>
          )}
          <Files items={f.templates} />
        </>
      )}
      {pane === "settings" && (
        <div className="bp-split">
          <section>
            <h3>Cài đặt chung</h3>
            <p>Quản lý · {display(0)} có quyền cập nhật</p>
            <p>
              Giám đốc · {display(2)} xem quy trình, trừ nháp của người khác
            </p>
            {edit && <button className="bp-row" onClick={()=>open("metrics")}>Chỉ số trên Dashboard</button>}
            <button className="bp-row" onClick={()=>go({pane:"reports",report:"dashboard"})}>Bố cục Dashboard</button>
            {manager &&
              processMenu
                .filter((a) => !f.closed || a[0] === "closeFlow")
                .flatMap((a) => a[2] || [a])
                .filter((a) =>
                  [
                    "rename",
                    "forward",
                    "grant",
                    "printing",
                    "admin",
                    "labels",
                    "reasons",
                    "hook",
                    "closeFlow",
                  ].includes(a[0]),
                )
                .map((a) => (
                  <button
                    key={a[0]}
                    className="bp-row"
                    onClick={() => open(a[0])}
                  >
                    {a[0] === "closeFlow" && f.closed
                      ? "Mở lại quy trình"
                      : a[1]}
                  </button>
                ))}
          </section>
          <section>
            <h3>Giai đoạn</h3>
            {f.stages.map((s) => (
              <button
                key={s.id}
                className="bp-row"
                onClick={() => open(edit && s.hours ? "stage" : "team", s.id)}
              >
                {s.name} · {s.hours} giờ
              </button>
            ))}
          </section>
        </div>
      )}
      {pane === "email" && (
        <p>Chưa có lượt gửi. Bản thử không gửi email đến nhân viên.</p>
      )}
      {pane === "members" &&
        people
          .map((p, i) => ({
            p,
            i,
            steps: f.stages.filter((s) => s.team.includes(i)),
          }))
          .filter((v) => v.steps.length)
          .map(({ p, i, steps }) => (
            <div className="bp-row" key={i}>
              <Face id={i} />
              {p.name} · {p.team}
              <small>{steps.length} giai đoạn</small>
            </div>
          ))}
      {pane === "log" &&
        jobs
          .flatMap((j) => j.log.map((l) => ({ j, l })))
          .sort((a, b) => b.l.at - a.l.at)
          .map(({ j, l }, i) => (
            <button
              key={i}
              className="bp-row"
              onClick={() => go({ job: j.id })}
            >
              {time(l.at)} · {display(l.by)} · {j.id} · {l.what}
            </button>
          ))}
    </div>
  );
}
