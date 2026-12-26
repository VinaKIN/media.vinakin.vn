import { AvailabilityWarning } from "../FieldAvailability";
import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Field, ListField, options, read } from "../SalesUI";
import { ClientPicker } from "../ClientPicker";
import {
  RecordFields,
  useReadFields,
} from "../../../shared/record/RecordFields";
import { Combo } from "../../../shared/ui/Combo";
import { FormError } from "../../../shared/ui/form";
import { sameWord } from "../../../modules/settings/public";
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

// Words often written, offered while typing the content.
const templates: Record<string, string[]> = {
  "Lịch hẹn": [
    "Khảo sát công trình",
    "Gặp trao đổi phương án",
    "Mời xem hàng tại showroom",
    "Nghiệm thu, bàn giao",
  ],
  "Cuộc gọi": [
    "Gọi chào khách mới",
    "Hỏi phản hồi báo giá",
    "Xác nhận lịch giao hàng",
    "Hỏi thăm sau khi giao",
  ],
  "Đi tuyến": ["Thăm đại lý", "Đi tuyến khảo sát"],
};
const stopOf = (x: Row) =>
  [x.id, x.name, x.shipping || x.address].filter(Boolean).join(" · ");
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
  const [stops, route] = useState(
      source?.points?.split(" → ").join("\n") ?? "",
    ),
    [city, visit] = useState("");
  const readAll = useReadFields("activity");
  const id = r?.id ?? m.next("activity"),
    owner = m.leader ? rep || m.db[customer]?.rep || reps[0] : reps[0],
    meeting = type === "Lịch hẹn";
  // One hour by default, without rolling past the end of the day.
  const finish =
    end ||
    (start < "23:00"
      ? String(Number(start.slice(0, 2)) + 1).padStart(2, "0") + start.slice(2)
      : "23:59");
  const near = city
    ? m
        .rows("customer")
        .filter(
          (x) => x.active && !x.mergedInto && sameWord(x.city ?? "", city),
        )
    : [];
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
        if (!lead && !customer)
          throw new FormError({ customer: "Chọn khách hàng." });
        const data: Partial<Row> = {
          ...readAll(f),
          kind: "activity",
          group: type,
          name: get("name"),
          customer: customer || undefined,
          target: lead || undefined,
          rep: owner,
          date,
          priority: Number(get("priority") || source?.priority || 2),
          ...(f.has("deal") && { deal: get("deal") || undefined }),
          ...(f.has("order") && { order: get("order") || undefined }),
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
            ...(f.has("location") && { location: get("location") }),
            ...(f.has("attendees") && { attendees: get("attendees") }),
          });
        }
        if (type === "Cuộc gọi") {
          if (f.has("duration")) data.duration = Number(get("duration") || 0);
          if (f.has("outcome")) data.outcome = get("outcome");
        }
        if (type === "Đi tuyến") {
          const points = stops
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean);
          if (!points.length)
            throw new FormError({ points: "Nhập ít nhất một điểm đến." });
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
      <RecordFields
        kind="activity"
        row={source}
        slots={{
          customer: () =>
            lead ? (
              <p>
                Tiềm năng <b>{m.db[lead]?.name ?? lead}</b>
              </p>
            ) : (
              <ClientPicker
                name="customer"
                value={customer}
                onPick={choose}
                required
              />
            ),
          name: () => (
            <label>
              {titles[type] ?? "Nội dung"} *
              <input
                name="name"
                required
                defaultValue={source?.name ?? from?.name ?? ""}
                list="sx-activity-templates"
              />
              <datalist id="sx-activity-templates">
                {(templates[type] ?? taskTemplates).map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
          ),
          date: () => (
            <label>
              {type === "Nhiệm vụ" ? "Hạn" : "Ngày"} *
              <input
                type="date"
                required
                value={date}
                onChange={(e) => day(e.target.value)}
              />
            </label>
          ),
          time: () => (
            <>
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
                </>
              )}
            </>
          ),
          status: (f) =>
            type === "Nhiệm vụ" ? (
              <Field
                name="status"
                label={f.label}
                options={["Cần làm", "Đang làm"]}
                value={source?.status || "Cần làm"}
                required
              />
            ) : null,
          progress: (f) =>
            type === "Nhiệm vụ" ? (
              <Field
                name="progress"
                label={f.label}
                type="number"
                max={100}
                step={1}
                value={source?.progress ?? 0}
              />
            ) : null,
          location: (f) =>
            meeting ? (
              <Field
                name="location"
                label={f.label}
                value={source?.location}
                required={f.need}
              />
            ) : null,
          attendees: (f) =>
            meeting ? (
              <Field
                name="attendees"
                label={f.label}
                value={source?.attendees}
                required={f.need}
              />
            ) : null,
          duration: (f) =>
            type === "Cuộc gọi" ? (
              <Field
                name="duration"
                label={f.label}
                type="number"
                step={1}
                value={source?.duration ?? ""}
                required={f.need}
              />
            ) : null,
          outcome: (f) =>
            type === "Cuộc gọi" ? (
              <ListField
                name="outcome"
                list="call"
                label={f.label}
                value={source?.outcome}
                required={f.need}
              />
            ) : null,
          priority: (f) =>
            type !== "Cuộc gọi" ? (
              <Field
                name="priority"
                label={f.label}
                value={source?.priority ?? 2}
                options={[
                  ["1", "Cao"],
                  ["2", "Vừa"],
                  ["3", "Thấp"],
                ]}
              />
            ) : null,
          points: () =>
            type === "Đi tuyến" ? (
              <div className="ui-wide sx-stack">
                <label>
                  Các điểm đến, mỗi dòng một điểm *
                  <textarea
                    name="points"
                    rows={4}
                    required
                    value={stops}
                    onChange={(e) => route(e.target.value)}
                  />
                </label>
                <Combo
                  label="Chọn khách theo tỉnh/thành"
                  options={m.choices("city")}
                  value={city}
                  onPick={visit}
                />
                {city && (
                  <div className="sx-line">
                    {near.slice(0, 20).map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        aria-pressed={stops.includes(x.id)}
                        disabled={stops.includes(x.id)}
                        onClick={() =>
                          route(
                            [stops.trim(), stopOf(x)]
                              .filter(Boolean)
                              .join("\n"),
                          )
                        }
                      >
                        {x.name}
                      </button>
                    ))}
                    <small>
                      {near.length
                        ? near.length > 20
                          ? "Hiện 20 trong " + near.length + " khách."
                          : near.length + " khách ở " + city + "."
                        : "Chưa có khách ở " + city + "."}
                    </small>
                  </div>
                )}
              </div>
            ) : null,
          rep: (f) => (
            <label>
              {f.label}
              <select
                aria-label={f.label}
                value={owner}
                disabled={!m.leader}
                onChange={(e) => assign(e.target.value)}
              >
                {(m.leader ? reps : [reps[0]]).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              {m.leader && <AvailabilityWarning owner={owner} date={date} />}
            </label>
          ),
          deal: (f) => (
            <Field
              key={"deal" + customer}
              name="deal"
              label={f.label}
              required={f.need}
              options={options(
                m
                  .rows("deal")
                  .filter((x) => customer && x.customer === customer),
              )}
              value={
                source?.deal ||
                from?.deal ||
                (from?.kind === "deal" ? from.id : "")
              }
            />
          ),
          order: (f) => (
            <Field
              key={"order" + customer}
              name="order"
              label={f.label}
              required={f.need}
              options={options(
                m
                  .rows("order")
                  .filter((x) => customer && x.customer === customer),
              )}
              value={source?.order || (from?.kind === "order" ? from.id : "")}
            />
          ),
        }}
      />
      {overlap.length > 0 && (
        <p className="gold" role="status">
          Trùng giờ với{" "}
          {overlap
            .map((a) => a.name + " " + (a.allDay ? "cả ngày" : a.time))
            .join("; ")}{" "}
          ngày {vi(date)}. Vẫn có thể lưu.
        </p>
      )}
    </Dialog>
  );
}
