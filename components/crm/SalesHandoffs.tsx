import { previewB } from "../../scripts/marketing-v10/flag";
import { MarketingRecords } from "../../shared/shell/MarketingRecords";
import {
  handoffs,
  readRoom,
  sharedSeat,
  viewKey,
  type Handoff,
} from "../../shared/shell/marketing-data";
import { useSales } from "./useSales";

export function SalesHandoffs({ calls }: { calls: boolean }) {
  const m = useSales();
  // B has a separate handoff list and a different customer store.
  if (previewB) return <MarketingRecords role={m.role} mode={calls ? "calls" : "sales"} />;
  const key = (r: Handoff) => "MKT-V10-" + r.id;
  async function receive(row: Handoff) {
    try {
      const room = await readRoom("v10");
      const seat = sessionStorage.getItem(viewKey + "." + m.role);
      const r = handoffs(room, m.role).find((x) => x.id === row.id);
      if (
        !r ||
        m.role !== "sale" ||
        sessionStorage.getItem("vk.group.position") !== "sale" ||
        (seat && seat !== sharedSeat(m.role)) ||
        r.stage < 5 ||
        r.email !== row.email ||
        r.phone !== row.phone ||
        r.name !== row.name ||
        r.interest !== row.interest
      ) {
        m.warn("Phiếu đã thay đổi hoặc chưa được nhận. Mở lại bảng bàn giao.");
        return;
      }
      const id = key(r);
      m.run(
        {
          id,
          action: "save",
          marketingIntake: true,
          data: {
            kind: "lead",
            name: r.name,
            source: r.source || "Marketing",
            phone: r.phone,
            email: r.email,
            city: r.region,
            external: id,
            note: [r.brand, r.interest, "Phiếu Marketing " + r.id]
              .filter(Boolean)
              .join(" · "),
          },
        },
        "Đã tiếp nhận. Kiểm tra thông tin trước khi chuyển thành khách.",
        { tab: "Tiềm năng", view: id, full: "1", section: "" },
      );
    } catch {
      m.warn("Chưa đọc được bàn giao. Chưa ghi hồ sơ.");
    }
  }
  return (
    <MarketingRecords
      role={m.role}
      mode={calls ? "calls" : "sales"}
      action={(r) => {
        const id = key(r),
          existing = m.db[id];
        if (existing?.kind === "lead" && existing.external === id)
          return (
            <a
              href={m.href("crm-customers", {
                tab: "Tiềm năng",
                view: id,
                full: "1",
              })}
            >
              Mở tiềm năng Kinh doanh
            </a>
          );
        if (m.role !== "sale" || calls) return null;
        if (r.stage < 5) return <small>Mở phiếu để nhận việc trước</small>;
        return (
          <button type="button" onClick={() => receive(r)}>
            Tiếp nhận vào Kinh doanh
          </button>
        );
      }}
    />
  );
}
