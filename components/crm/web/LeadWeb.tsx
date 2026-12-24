import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Facts, Field, read } from "../SalesUI";
import { Listing } from "../record/Listing";
import type { Row } from "../../../lib/crm/sales-model";
import { num, vi } from "../../../lib/crm/sales-calc";
import { followUp } from "../../../lib/crm/sales-web";
import {
  answerDue,
  answerText,
  becameCustomer,
  becameCustomerText,
  canErase,
  consentState,
  formNames,
  noContact,
  noContactText,
  partyNames,
  purposeNames,
  sourceNames,
} from "../../../lib/crm/web-view";
import { purposes, type Purpose } from "../../../lib/web/contract";

export const consentTab = "Sự đồng ý";
export const clock = (at: string) =>
  new Date(at).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
const times: Record<string, string> = {
  any: "Bất kỳ",
  morning: "Buổi sáng",
  afternoon: "Buổi chiều",
  evening: "Buổi tối",
};

// What needs a decision: the first answer, a matching customer, the work to do.
export function WebBrief({ row: r }: { row: Row }) {
  const m = useSales(),
    left = answerDue(m.db, r, m.now),
    { seen, hidden } = m.sameContact(r),
    linked = m.db[r.customer ?? ""],
    work = followUp(r),
    made = m
      .rows("activity")
      .find((a) => a.target === r.id && a.name === work?.name);
  if (!r.web) return null;
  const link = (customer: string, message: string) =>
    m.run({ id: r.id, action: "link", data: { customer } }, message);
  return (
    <>
      {noContact(r) && (
        <p className="red" role="status">
          {noContactText}
        </p>
      )}
      {r.erase && (
        <p className="gold" role="status">
          Khách đã yêu cầu xóa dữ liệu, xử lý trước {vi(r.erase.due)}. Chưa
          chuyển thành khách hàng được.
        </p>
      )}
      {left !== undefined && (
        <p className={left < 0 ? "red" : "gold"} role="status">
          {answerText(m.db, r, m.now)} để phản hồi lần đầu. Đổi trạng thái để
          ghi nhận đã phản hồi.
        </p>
      )}
      {linked ? (
        <div className="sx-line">
          <a
            className="sx-link"
            href={m.href("crm-customers", { view: linked.id })}
          >
            Đã gắn với {linked.id} · {linked.name}
          </a>
          <button
            type="button"
            onClick={() => link("", "Đã bỏ gắn khách hàng.")}
          >
            Bỏ gắn
          </button>
        </div>
      ) : (
        (seen.length > 0 || hidden > 0) && (
          <section className="panel sx-stack" aria-label="Hồ sơ trùng">
            <h3>Trùng điện thoại hoặc email</h3>
            {seen.map((c) => (
              <div key={c.id} className="sx-line">
                <a href={m.href("crm-customers", { view: c.id })}>
                  {c.id} · {c.name}
                </a>
                <button
                  type="button"
                  onClick={() => link(c.id, "Đã gắn vào " + c.id + ".")}
                >
                  Gắn vào khách này
                </button>
              </div>
            ))}
            {hidden > 0 && (
              <p>
                Trùng với khách do người khác phụ trách. Báo QLKD để quyết định.
              </p>
            )}
            <small>
              Không tự gộp. Nếu là khách khác, bấm Chuyển thành khách và chọn
              Tạo khách mới. Khi gắn, phiếu và việc đang mở chuyển cho người phụ
              trách khách đó.
            </small>
          </section>
        )
      )}
      {work && (
        <p className="sx-line">
          <span>
            Việc theo biểu mẫu: <b>{work.name}</b>
          </span>
          {made ? (
            <a
              className="sx-link"
              href={m.href("crm-activities", { view: made.id })}
            >
              {made.id} · {made.status}
            </a>
          ) : (
            !noContact(r) && (
              <button
                type="button"
                onClick={() =>
                  m.run({ id: r.id, action: "followup" }, "Đã tạo việc.")
                }
              >
                Tạo việc
              </button>
            )
          )}
        </p>
      )}
    </>
  );
}
export function WebFacts({ row: r }: { row: Row }) {
  const w = r.web!;
  const items: [string, string | undefined][] = [
    ["Web gửi về", sourceNames[w.source] + " · " + formNames[w.form]],
    ["Nhận lúc", clock(w.received)],
    ["Đối tượng", w.party && partyNames[w.party]],
    ["Chủ đề", w.topic],
    ["Loại công trình", w.building],
    ["Cửa quan tâm", w.door],
    ["Hệ quan tâm", w.systems?.join(", ")],
    ["Giờ gọi thuận tiện", w.bestTime && times[w.bestTime]],
    [
      "Hẹn showroom",
      w.visit &&
        vi(w.visit.date) +
          " · " +
          times[w.visit.slot] +
          " · " +
          w.visit.people +
          " người",
    ],
    ["Công trình", w.project],
    ["Diện tích dự kiến", w.area ? num(w.area) + " m²" : undefined],
    [
      "Bản vẽ",
      w.file &&
        w.file.ref + " · " + w.file.type + " · hết hạn " + vi(w.file.expires),
    ],
    ["Trang gửi", w.page],
    ["Chiến dịch", w.campaign],
  ];
  return (
    <>
      <h3>Thông tin từ web</h3>
      <Facts items={items.filter((x): x is [string, string] => !!x[1])} />
      {w.file && <small>CRM chỉ giữ mã tham chiếu, không tải bản vẽ về.</small>}
    </>
  );
}

// Consent by purpose. The history only grows and the latest entry decides.
export function Consents({ row: r }: { row: Row }) {
  const m = useSales(),
    [changing, change] = useState<Purpose>(),
    [asking, ask] = useState<"erase" | "forget">(),
    now = consentState(r),
    given = now.find((x) => x.purpose === changing)?.granted;
  return (
    <>
      <Listing
        empty=""
        head={["Mục đích", "Hiện tại", "Thao tác"]}
        rows={now.map((x) => ({
          key: x.purpose,
          cells: [
            x.name,
            x.granted ? (
              <b key="s" className="green">
                Đồng ý
              </b>
            ) : x.asked ? (
              <b key="s" className="red">
                Đã rút
              </b>
            ) : (
              "Chưa có"
            ),
            r.active && (
              <button
                key="b"
                type="button"
                aria-label={
                  (x.granted ? "Ghi rút đồng ý: " : "Ghi đồng ý: ") + x.name
                }
                onClick={() => change(x.purpose)}
              >
                {x.granted ? "Ghi rút" : "Ghi đồng ý"}
              </button>
            ),
          ],
        }))}
      />
      <h3>Lịch sử đồng ý</h3>
      {!r.consents?.length && <p>Chưa có bản ghi. Coi như chưa đồng ý.</p>}
      {[...(r.consents ?? [])]
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((c, i) => (
          <div key={i} className="sx-event">
            <b>
              {purposeNames[c.purpose]} · {c.granted ? "Đồng ý" : "Rút đồng ý"}
            </b>
            <small>
              {clock(c.at)} {c.notice}
            </small>
          </div>
        ))}
      {r.kind === "lead" && r.active && (
        <>
          <h3>Xóa dữ liệu cá nhân</h3>
          {becameCustomer(m.db, r) ? (
            <p>{becameCustomerText}</p>
          ) : r.erase ? (
            <p className="gold">
              Đã yêu cầu ngày {vi(r.erase.asked)}, xử lý trước {vi(r.erase.due)}
              .
            </p>
          ) : (
            <p>Dùng khi khách yêu cầu. QLKD hoặc Giám đốc duyệt.</p>
          )}
          <div className="sx-line">
            {!r.erase && !becameCustomer(m.db, r) && (
              <button type="button" onClick={() => ask("erase")}>
                Ghi yêu cầu xóa
              </button>
            )}
            {m.leader &&
              r.erase &&
              !becameCustomer(m.db, r) &&
              canErase(m.db, r) && (
                <button type="button" onClick={() => ask("forget")}>
                  Duyệt xóa dữ liệu
                </button>
              )}
            {!canErase(m.db, r) && (
              <span>Khách đã có đơn, phải giữ chứng từ.</span>
            )}
          </div>
        </>
      )}
      {changing && (
        <Dialog
          title={(given ? "Rút đồng ý" : "Ghi đồng ý") + " · " + r.id}
          save="Ghi nhận"
          onClose={() => change(undefined)}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: r.id,
                  action: "consent",
                  reason: read(f, "reason"),
                  data: {
                    consents: [
                      {
                        purpose: read(f, "purpose") as Purpose,
                        granted: !given,
                        at: m.now,
                        notice: "",
                      },
                    ],
                  },
                },
                "Đã ghi nhận. Có hiệu lực ngay.",
              )
            )
              change(undefined);
          }}
        >
          <Field
            name="purpose"
            label="Mục đích"
            required
            value={changing}
            options={purposes
              .filter((p) => p === changing)
              .map((p) => [p, purposeNames[p]] as const)}
          />
          <Field
            name="reason"
            type="textarea"
            required
            label="Căn cứ"
            hint="Ví dụ: khách gọi điện ngày 18/12, văn bản số…"
          />
        </Dialog>
      )}
      {asking && (
        <Dialog
          title={
            (asking === "erase" ? "Yêu cầu xóa dữ liệu" : "Duyệt xóa dữ liệu") +
            " · " +
            r.id
          }
          save={asking === "erase" ? "Ghi yêu cầu" : "Xóa dữ liệu"}
          onClose={() => ask(undefined)}
          onSave={(f) => {
            if (
              m.run(
                { id: r.id, action: asking, reason: read(f, "reason") },
                asking === "erase"
                  ? "Đã đưa vào danh sách chờ xóa."
                  : "Đã xóa dữ liệu cá nhân.",
              )
            )
              ask(undefined);
          }}
        >
          {asking === "erase" ? (
            <Field name="reason" type="textarea" label="Căn cứ" required />
          ) : (
            <p>
              Xóa tên, điện thoại, email, nội dung của {r.name} trong hồ sơ, ghi
              chú và nhật ký. Mã {r.id} vẫn giữ. Không hoàn tác được.
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}
