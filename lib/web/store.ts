// Kho PostgreSQL của đầu nhận. Chỉ gọi một hàm crm.web_accept bằng role crm_intake.
import type { Pool } from "pg";
import { z } from "zod";
import { normalizePhone } from "./contract";
import type { Incoming, IntakeStore } from "./intake";
import { mapStage, responseDeadline } from "./rules";

/** Giá trị suy ra từ sự kiện, tính bằng đúng hàm nghiệp vụ mà bản mô phỏng dùng. */
export function derive({ event, receivedAt, stages }: Incoming) {
  if (event.type === "lead.submitted")
    return {
      phone: normalizePhone(event.data.phone),
      respond_by: responseDeadline(new Date(receivedAt)).toISOString(),
    };
  if (event.type === "dealer.requested") return { phone: normalizePhone(event.data.phone) };
  if (event.type === "dossier.upserted") return { stage: mapStage(event.data.stage, stages) };
  return {};
}

// Login phải thuộc đúng một nhóm: crm_intake.
const safeRole = `select current_user='crm_intake' and not rolsuper and not rolbypassrls and not exists(
 select from pg_roles g where g.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader','crm_web','crm_data')
 and pg_has_role(session_user,g.oid,'member')) ok from pg_roles where rolname=session_user`;

// Khi kết nối đang được mượn, pool không nghe lỗi của nó. Thiếu hàm này, mất kết nối giữa giao dịch
// sẽ thành uncaughtException của cả tiến trình; câu lệnh đang chạy vẫn tự báo lỗi như thường.
const ignore = () => undefined;

export function postgresStore(pool: Pool): IntakeStore {
  return {
    async accept(incoming) {
      const { tenant, source, event, contentHash } = incoming;
      const c = await pool.connect();
      c.on("error", ignore);
      let failed: Error | undefined;
      try {
        await c.query("begin");
        if (!(await c.query(safeRole)).rows[0]?.ok) throw Error("Unsafe database role");
        const { rows } = await c.query("select crm.web_accept($1,$2,$3,$4,$5,$6,$7,$8) result", [
          tenant,
          source,
          event.event_id,
          event.type,
          // PostgreSQL không nhận mọi múi giờ mà chuẩn ISO cho phép.
          new Date(event.occurred_at).toISOString(),
          Buffer.from(contentHash, "hex"),
          JSON.stringify(event.data),
          JSON.stringify(derive(incoming)),
        ]);
        const result = z.enum(["stored", "duplicate", "conflict"]).parse(rows[0].result);
        // Chỉ trả lời web sau khi giao dịch đã ghi bền vững.
        await c.query("commit");
        return result;
      } catch (error) {
        failed = error instanceof Error ? error : Error("intake");
        await c.query("rollback").catch(() => undefined);
        throw error;
      } finally {
        c.release(failed);
        c.off("error", ignore);
      }
    },
  };
}
