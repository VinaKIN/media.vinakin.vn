import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Field, read } from "../SalesUI";
import { reps } from "../../../lib/crm/presentation";
import { idFor, type Row } from "../../../lib/crm/sales-model";
import { ensure, resolveCustomer, vi } from "../../../lib/crm/sales-calc";
import type { Command } from "../../../lib/crm/sales-store";

export type QuickKind = "call" | "task" | "meet" | "message";
export const quickLabels: [QuickKind, string][] = [
  ["call", "Cuộc gọi"],
  ["task", "Nhiệm vụ"],
  ["meet", "Lịch hẹn"],
  ["message", "Tin nhắn/Email"],
];
export const callResults = [
  "Đã nghe",
  "Không nghe máy",
  "Hẹn gọi lại",
  "Sai số",
];
const taskTemplates = ["Lên bản vẽ", "Gửi bản vẽ", "Chuẩn bị tài liệu"];
const messages: [string, (name: string) => string][] = [
  [
    "Hẹn khảo sát",
    (n) =>
      "Chào anh/chị " +
      n +
      ", VinaKIN xin hẹn lịch khảo sát công trình. Anh/chị cho biết thời gian thuận tiện nhé.",
  ],
  [
    "Gửi báo giá",
    (n) =>
      "Chào anh/chị " +
      n +
      ", báo giá đã sẵn sàng. Anh/chị xem và phản hồi giúp VinaKIN trước ngày hết hiệu lực.",
  ],
  [
    "Nhắc công nợ",
    (n) =>
      "Chào anh/chị " +
      n +
      ", VinaKIN xin nhắc khoản đến hạn theo đơn hàng. Anh/chị vui lòng kiểm tra giúp.",
  ],
];

// Appointments saved without an end time are taken to last one hour.
const hourLater = (time = "00:00") =>
  String(Number(time.slice(0, 2)) + 1).padStart(2, "0") + time.slice(2);

// Customer and linked record of whatever the popup was opened from.
function links(row: Row) {
  return {
    customer: row.kind === "customer" ? row.id : row.customer,
    deal: row.kind === "deal" ? row.id : row.deal,
    order: row.kind === "order" ? row.id : row.order,
    contact: row.kind === "contact" ? row.id : undefined,
    target: row.kind === "lead" ? row.id : undefined,
  };
}

export function QuickDialog({
  row,
  kind,
  close,
}: {
  row: Row;
  kind: QuickKind;
  close: () => void;
}) {
  const m = useSales(),
    link = links(row);
  const client = m.db[resolveCustomer(m.db, link.customer ?? "")];
  const person =
    row.kind === "contact"
      ? row
      : m
          .rows("contact")
          .find((c) => c.customer === client?.id && c.main && c.active);
  const who = person?.name ?? client?.name ?? row.name,
    phone = person?.phone || client?.phone || row.phone;
  const defaultRep = m.leader ? row.rep || client?.rep || reps[0] : reps[0];
  const [date, day] = useState(m.today),
    [start, from] = useState("09:00"),
    [end, until] = useState("10:00"),
    [allDay, whole] = useState(false),
    [rep, assign] = useState(defaultRep),
    [template, pick] = useState(0),
    [text, write] = useState(() => messages[0][1](who)),
    [copied, flag] = useState(false);
  const overlap =
    kind === "meet"
      ? m
          .rows("activity")
          .filter(
            (a) =>
              a.group === "Lịch hẹn" &&
              a.status !== "Hoàn thành" &&
              a.rep === rep &&
              a.date === date &&
              (allDay ||
                a.allDay ||
                ((a.time ?? "00:00") < end &&
                  (a.end || hourLater(a.time)) > start)),
          )
      : [];
  if (kind === "message")
    return (
      <Dialog title="Soạn tin nhắn / Email" onClose={close}>
        <p className="gold">Không gửi từ CRM. Chép nội dung rồi gửi ở nơi khác.</p>
        <label className="sx-label">
          Mẫu
          <select
            value={template}
            onChange={(e) => {
              pick(Number(e.target.value));
              write(messages[Number(e.target.value)][1](who));
              flag(false);
            }}
          >
            {messages.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="sx-label">
          Nội dung
          <textarea
            rows={6}
            value={text}
            onChange={(e) => {
              write(e.target.value);
              flag(false);
            }}
          />
        </label>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => flag(true),
              () => m.warn("Trình duyệt chặn chép. Hãy bôi đen và chép tay."),
            )
          }
        >
          Chép nội dung
        </button>
        {copied && <p role="status">Đã chép.</p>}
      </Dialog>
    );
  return (
    <Dialog
      title={
        kind === "call"
          ? "Ghi cuộc gọi"
          : kind === "task"
            ? "Giao nhiệm vụ"
            : "Đặt lịch hẹn"
      }
      onClose={close}
      onSave={(f) => {
        const get = (k: string) => read(f, k);
        ensure(client || link.target, "Hồ sơ chưa gắn khách hàng.");
        const id = m.next("activity"),
          owner = m.leader ? get("rep") || defaultRep : reps[0];
        const base = {
          kind: "activity" as const,
          customer: client?.id,
          target: link.target,
          deal: link.deal,
          order: link.order,
          contact: link.contact,
          rep: owner,
          note: get("note"),
          date,
          priority: Number(get("priority") || 2),
        };
        const commands: Command[] = [];
        if (kind === "call") {
          commands.push(
            {
              id,
              action: "save",
              data: {
                ...base,
                name: "Gọi " + who,
                group: "Cuộc gọi",
                time: start,
                duration: Number(get("duration") || 0),
              },
            },
            {
              id,
              action: "finish",
              reason: [get("outcome"), get("note")].filter(Boolean).join(" · "),
            },
          );
          if (get("next"))
            commands.push({
              id: idFor("HD-", Number(id.slice(3)) + 1),
              action: "save",
              data: {
                ...base,
                name: get("next"),
                group: "Nhiệm vụ",
                date: get("nextDate") || m.today,
                time: "09:00",
                note: "",
              },
            });
        } else if (kind === "task") {
          const status = get("status");
          commands.push({
            id,
            action: "save",
            data: {
              ...base,
              name: get("name"),
              group: "Nhiệm vụ",
              time: "17:00",
              progress: Number(get("progress") || 0),
              status: status === "Đang làm" ? status : "Cần làm",
            },
          });
          if (status === "Hoàn thành")
            commands.push({
              id,
              action: "finish",
              reason: get("note") || "Hoàn thành khi ghi nhận",
            });
        } else {
          ensure(allDay || end > start, "Giờ kết thúc phải sau giờ bắt đầu.");
          commands.push({
            id,
            action: "save",
            data: {
              ...base,
              name: get("name"),
              group: "Lịch hẹn",
              location: get("location"),
              allDay,
              time: allDay ? "00:00" : start,
              end: allDay ? "23:59" : end,
              attendees: get("attendees"),
            },
          });
        }
        if (m.run(commands, "Đã lưu " + id)) close();
      }}
    >
      <p>
        {client?.name ?? row.name}
        {row.kind !== "customer" && " · " + row.id}
      </p>
      {kind === "call" && phone && (
        <a className="sx-link" href={"tel:" + phone.replace(/[^\d+]/g, "")}>
          Gọi {phone}
        </a>
      )}
      <div className="sx-fields">
        {kind !== "call" && (
          <label>
            {kind === "task" ? "Tiêu đề *" : "Tiêu đề buổi hẹn *"}
            <input
              name="name"
              required
              list={kind === "task" ? "sx-task-templates" : undefined}
            />
            <datalist id="sx-task-templates">
              {taskTemplates.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
        )}
        <label>
          {kind === "task" ? "Hạn *" : "Ngày *"}
          <input
            type="date"
            required
            value={date}
            onChange={(e) => day(e.target.value)}
          />
        </label>
        {kind !== "task" && (
          <label>
            {kind === "call" ? "Giờ" : "Bắt đầu"}
            <input
              type="time"
              required
              disabled={allDay}
              value={start}
              onChange={(e) => from(e.target.value)}
            />
          </label>
        )}
        {kind === "call" && (
          <>
            <Field
              name="duration"
              label="Thời lượng (phút)"
              type="number"
              step={1}
            />
            <Field
              name="outcome"
              label="Kết quả"
              options={callResults}
              required
            />
            <Field name="next" label="Việc tiếp theo" />
            <Field name="nextDate" label="Hạn việc tiếp theo" type="date" />
          </>
        )}
        {kind === "meet" && (
          <>
            <label>
              Kết thúc
              <input
                type="time"
                required
                disabled={allDay}
                value={end}
                onChange={(e) => until(e.target.value)}
              />
            </label>
            <label>
              <span>
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => whole(e.target.checked)}
                />
                Cả ngày
              </span>
            </label>
            <Field name="location" label="Địa điểm" />
          </>
        )}
        {kind === "task" && (
          <>
            <Field
              name="priority"
              label="Ưu tiên"
              value="2"
              options={[
                ["1", "Cao"],
                ["2", "Vừa"],
                ["3", "Thấp"],
              ]}
            />
            <Field
              name="status"
              label="Trạng thái"
              value="Cần làm"
              options={["Cần làm", "Đang làm", "Hoàn thành"]}
            />
          </>
        )}
      </div>
      {overlap.length > 0 && (
        <p className="gold" role="status">
          Trùng giờ với {overlap.map((a) => a.name + " " + a.time).join("; ")}{" "}
          ngày {vi(date)}. Vẫn có thể lưu.
        </p>
      )}
      <details>
        <summary>Thông tin khác</summary>
        <div className="sx-fields">
          <label>
            Người thực hiện
            <select
              name="rep"
              value={rep}
              disabled={!m.leader}
              onChange={(e) => assign(e.target.value)}
            >
              {reps.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          {kind === "task" && (
            <Field
              name="progress"
              label="Tiến độ (%)"
              type="number"
              max={100}
              step={1}
              value={0}
            />
          )}
          {kind === "meet" && (
            <Field name="attendees" label="Người tham gia" />
          )}
          <Field name="note" type="textarea" label="Ghi chú" />
        </div>
      </details>
    </Dialog>
  );
}
