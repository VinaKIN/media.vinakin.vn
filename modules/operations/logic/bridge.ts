import { execute, nextCode } from "../../../lib/crm/sales-store";
import type { DB, Changes } from "../../../lib/crm/sales-model";
import { channels, type Task } from "./control";
// Chỉ dùng cho dữ liệu mẫu. Không dùng số điện thoại hoặc thông tin của khách thật.
export function routeToCRM(base: DB, delta: Changes, t: Task, now: string) {
  if (!t.rep || t.customer || t.stage !== "Chờ tiếp nhận") return delta;
  const all = { ...base, ...delta.rows };
  const external = JSON.stringify([t.channel, t.account, t.event]);
  const known = Object.values(all).find(
    (r) => r.kind === "lead" && r.external === external,
  );
  if (known) {
    if (
      known.deleted ||
      !known.active ||
      (t.lead && t.lead !== known.id) ||
      known.rep !== t.rep
    )
      throw Error("Tiềm năng đã đổi. Đối chiếu phân công trong CRM.");
    t.lead = known.id;
    return delta;
  }
  if (t.lead) throw Error("Không tìm thấy tiềm năng để đối chiếu.");
  const id = nextCode(all, "lead");
  const next = execute(
    base,
    delta,
    "manager",
    {
      id,
      action: "save",
      data: {
        kind: "lead",
        name: "Yêu cầu " + t.brand + " · " + id,
        city: t.city,
        source: channels[t.channel][0],
        external,
        rep: t.rep,
        email: id.toLowerCase() + "@example.test",
        note: "Tiếp nhận mẫu · " + t.brand + " · miền " + t.zone,
      },
    },
    now,
  );
  t.lead = id;
  return next;
}
