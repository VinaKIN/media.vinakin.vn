import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Field, options, read } from "../SalesUI";
import { reps } from "../../../lib/crm/presentation";
import { tasks, type Row } from "../../../lib/crm/sales-model";
import { ensure, vi } from "../../../lib/crm/sales-calc";
import { clashes, isDay } from "../../../lib/crm/calendar";
import { taskTemplates } from "../record/QuickActions";

const kinds = [...tasks, "Báo giá"];
const titles: Record<string, string> = {
  "Nhiệm vụ": "Tiêu đề nhiệm vụ",
  "Lịch hẹn": "Tiêu đề buổi hẹn",
  "Cuộc gọi": "Nội dung gọi",
  "Đi tuyến": "Tên tuyến",
};

// One popup per type of activity: only the fields that type needs are shown.
export function ActivityForm({ r }: { r?: Row }) {
  const m = useSales(),
    p = m.params,
    from = m.db[p.from],
    copied = !r && m.db[p.copy]?.kind === "activity" ? m.db[p.copy] : undefined,
    source = r ?? copied;
  const lead = source?.target || (from?.kind === "lead" ? from.id : "");
  const [type, pick] = useState(
      source?.group || (kinds.includes(p.type) ? p.type : kinds[0]),
    ),
    [customer, choose] = useState(
      source?.customer ??
        (from?.kind === "customer" ? from.id : from?.customer) ??
        "",
    ),
    [rep, assign] = useState(source?.rep || ""),
    [date, day] = useState(source?.date ?? (isDay(p.day) ? p.day : m.today)),
    [start, begin] = useState(
      source?.time || (/^\d\d:\d\d$/.test(p.time) ? p.time : "09:00"),
    ),
    [end, until] = useState(source?.end || ""),
    [allDay, whole] = useState(!!source?.allDay);
  const id = r?.id ?? m.next("activity"),
    owner = m.leader ? rep || m.db[customer]?.rep || reps[0] : reps[0],
    meeting = type === "Lịch hẹn";
  // One hour by default, without rolling past the end of the day.
  const finish =
    end ||
    (start < "23:00"
      ? String(Number(start.slice(0, 2)) + 1).padStart(2, "0") + start.slice(2)
      : "23:59");
  const overlap = meeting
    ? clashes(m.rows("activity"), {
        id,
        rep: owner,
        date,
        start,
        end: finish,
        allDay,
      })
    : [];
  return (
    <Dialog
      title={(r ? "Sửa " + r.id + " · " : "Thêm · ") + type}
      onClose={() =>
        m.set(
          {
            view: "",
            edit: "",
            op: "",
            from: "",
            copy: "",
            type: "",
            time: "",
          },
          true,
        )
      }
      onSave={(f) => {
        const get = (k: string) => read(f, k);
        const data: Partial<Row> = {
          kind: "activity",
          group: type,
          name: get("name"),
          customer: customer || undefined,
          target: lead || undefined,
          rep: owner,
          date,
          priority: Number(get("priority") || 2),
          repeat: get("repeat"),
          deal: get("deal") || undefined,
          order: get("order") || undefined,
          note: get("note"),
          time: meeting && allDay ? "00:00" : start,
        };
        if (type === "Nhiệm vụ")
          Object.assign(data, {
            progress: Number(get("progress") || 0),
            status: get("status") || "Cần làm",
          });
        if (meeting) {
          ensure(
            allDay || finish > start,
            "Giờ kết thúc phải sau giờ bắt đầu.",
          );
          Object.assign(data, {
            allDay,
            end: allDay ? "23:59" : finish,
            location: get("location"),
            attendees: get("attendees"),
          });
        }
        if (type === "Cuộc gọi") data.duration = Number(get("duration") || 0);
        if (type === "Đi tuyến") {
          const points = get("points")
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean);
          ensure(points.length, "Nhập ít nhất một điểm đến.");
          data.points = points.join(" → ");
        }
        if (m.run({ id, action: "save", data }, "Đã lưu " + id))
          m.set(
            {
              view: id,
              edit: "",
              from: "",
              op: "",
              type: "",
              time: "",
              copy: "",
            },
            true,
          );
      }}
    >
      <div className="sx-line" role="group" aria-label="Loại hoạt động">
        {(r ? [type] : kinds).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === type}
            onClick={() => k==="Đi tuyến"&&!r?m.set({tour:"all",vt:"new",view:"",type:"",from:customer}):pick(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="sx-fields">
        {lead ? (
          <p>
            Tiềm năng <b>{m.db[lead]?.name ?? lead}</b>
          </p>
        ) : (
          <label>
            Khách hàng *
            <select
              required
              value={customer}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Chọn khách hàng</option>
              {m
                .rows("customer")
                .filter((x) => x.active && !x.mergedInto)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.id}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          {titles[type] ?? "Nội dung"} *
          <input
            name="name"
            required
            defaultValue={source?.name ?? from?.name ?? ""}
            list={type === "Nhiệm vụ" ? "sx-activity-templates" : undefined}
          />
          <datalist id="sx-activity-templates">
            {taskTemplates.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>
        <label>
          {type === "Nhiệm vụ" ? "Hạn" : "Ngày"} *
          <input
            type="date"
            required
            value={date}
            onChange={(e) => day(e.target.value)}
          />
        </label>
        <label>
          {meeting ? "Bắt đầu" : "Giờ"} *
          <input
            type="time"
            required
            disabled={meeting && allDay}
            value={start}
            onChange={(e) => {
              begin(e.target.value);
              // An end that would now come first falls back to one hour later.
              if (end && end <= e.target.value) until("");
            }}
          />
        </label>
        {type === "Nhiệm vụ" && (
          <>
            <Field
              name="status"
              label="Trạng thái"
              options={["Cần làm", "Đang làm"]}
              value={source?.status || "Cần làm"}
              required
            />
            <Field
              name="progress"
              label="Tiến độ (%)"
              type="number"
              max={100}
              step={1}
              value={source?.progress ?? 0}
            />
          </>
        )}
        {meeting && (
          <>
            <label>
              Kết thúc *
              <input
                type="time"
                required
                disabled={allDay}
                value={finish}
                onChange={(e) => until(e.target.value)}
              />
            </label>
            <label>
              <span>
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => whole(e.target.checked)}
                />{" "}
                Cả ngày
              </span>
            </label>
            <Field name="location" label="Địa điểm" value={source?.location} />
            <Field
              name="attendees"
              label="Người tham gia"
              value={source?.attendees}
            />
          </>
        )}
        {type === "Cuộc gọi" && (
          <Field
            name="duration"
            label="Thời lượng dự kiến (phút)"
            type="number"
            step={1}
            value={source?.duration ?? ""}
          />
        )}
        {type !== "Cuộc gọi" && (
          <Field
            name="priority"
            label="Ưu tiên"
            value={source?.priority ?? 2}
            options={[
              ["1", "Cao"],
              ["2", "Vừa"],
              ["3", "Thấp"],
            ]}
          />
        )}
      </div>
      {type === "Đi tuyến" && (
        <Field
          name="points"
          type="textarea"
          label="Các điểm đến, mỗi dòng một điểm"
          value={source?.points?.split(" → ").join("\n")}
          required
        />
      )}
      {overlap.length > 0 && (
        <p className="gold" role="status">
          Trùng giờ với{" "}
          {overlap
            .map((a) => a.name + " " + (a.allDay ? "cả ngày" : a.time))
            .join("; ")}{" "}
          ngày {vi(date)}. Vẫn có thể lưu.
        </p>
      )}
      <details>
        <summary>Thông tin khác</summary>
        <div className="sx-fields">
          <label>
            Người thực hiện
            <select
              value={owner}
              disabled={!m.leader}
              onChange={(e) => assign(e.target.value)}
            >
              {(m.leader ? reps : [reps[0]]).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <Field
            name="repeat"
            label="Lặp lại"
            options={["Tuần", "Tháng"]}
            value={source?.repeat}
          />
          <Field
            key={"deal" + customer}
            name="deal"
            label="Cơ hội"
            options={options(
              m.rows("deal").filter((x) => customer && x.customer === customer),
            )}
            value={
              source?.deal ||
              from?.deal ||
              (from?.kind === "deal" ? from.id : "")
            }
          />
          <Field
            key={"order" + customer}
            name="order"
            label="Đơn hàng"
            options={options(
              m
                .rows("order")
                .filter((x) => customer && x.customer === customer),
            )}
            value={source?.order || (from?.kind === "order" ? from.id : "")}
          />
          <Field
            name="note"
            type="textarea"
            label="Ghi chú"
            value={source?.note}
          />
        </div>
      </details>
    </Dialog>
  );
}
