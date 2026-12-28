import { useState } from "react";
import {
  ArrowUpRight,
  BookOpenText,
  Bot,
  Send,
  UserRound,
  FilePenLine,
} from "lucide-react";
import { advise, reply } from "./logic/advisor";
import { pending } from "./logic/model";
import { Field, Pill, OrderLine, useDesk } from "./shared";
const prompts = [
  "Đơn nào quá hạn?",
  "Đơn nào đang chờ kế toán?",
  "Còn thiếu bao nhiêu doanh số?",
  "Nếu DH-053 trễ sang tháng sau?",
  "Cần ưu tiên việc gì hôm nay?",
];
export function Advisor({
  prefill,
}: {
  prefill: (id: string, task: string) => void;
}) {
  const { s, v, manager, nav, show, today } = useDesk();
  const [message, type] = useState(""),
    [query, ask] = useState("Cần ưu tiên việc gì hôm nay?"),
    [audience, switchTo] = useState(false),
    [draft, edit] = useState("");
  const response = advise(s, v.role, today, v.period, query),
    source = response.orders[0];
  const customer = reply(query);
  const send = (text: string) => {
    ask(text.trim());
    type("");
    edit("");
  };
  return (
    <>
      <div className="wf-tabs">
        {["Trợ lý điều hành", "Soạn trả lời khách"].map((x, i) => (
          <button
            key={x}
            aria-pressed={audience === !!i}
            onClick={() => {
              switchTo(!!i);
              send(i ? "Xin chào, tôi cần tư vấn" : prompts[0]);
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="xp-grid xp-ask">
        <section className="wf-card">
          <div className="ts-between">
            <h3>
              <Bot size={20} />
              Trợ lý VinaKIN
            </h3>
            <Pill tone="green">Trên máy · {v.period}</Pill>
          </div>
          <small>
            Tra cứu theo mẫu câu tiếng Việt và dữ liệu được xem. Không dùng mô
            hình sinh văn bản bên ngoài. Không nhập dữ liệu cá nhân.
          </small>
          <div className="xp-query">
            <UserRound size={16} />
            {query}
          </div>
          {audience ? (
            <>
              <Pill tone="amber">{customer.label}</Pill>
              <Field label="Nội dung dự kiến">
                <textarea
                  key={query}
                  rows={4}
                  defaultValue={"Trả lời tự động · " + customer.body}
                />
              </Field>
              <small>
                Chỉ soạn thử. Cần người phụ trách kiểm tra và duyệt mẫu. Chưa
                kết nối kênh gửi.
              </small>
            </>
          ) : (
            <>
              <div className="xp-answer" aria-live="polite">
                <h3>{response.title}</h3>
                <p>{response.body}</p>
              </div>
              {(response.goal || source) && (
                <div className="xp-evidence">
                  <h3>
                    <BookOpenText size={16} />
                    Hồ sơ nguồn
                  </h3>
                  {response.goal && (
                    <button
                      className="wf-link"
                      onClick={() => show(response.goal!)}
                    >
                      Mục tiêu trong kỳ <ArrowUpRight size={14} />
                    </button>
                  )}
                  {response.orders.map((o) => (
                    <OrderLine key={o.id} o={o} />
                  ))}
                </div>
              )}
              {manager && response.draft && source && pending(source) && (
                <div className="xp-route">
                  <Field label={"Nháp việc con · " + source.id}>
                    <input
                      value={draft || response.draft}
                      onChange={(e) => edit(e.target.value)}
                      maxLength={96}
                    />
                  </Field>
                  <button
                    className="wf-link"
                    onClick={() => prefill(source.id, draft || response.draft!)}
                  >
                    <FilePenLine size={16} />
                    Điền vào phiếu để xem lại
                  </button>
                  <small>
                    Kiểm tra vai xử lý và nhấn dấu cộng trong phiếu để lưu. Việc
                    mới sẽ chặn chuyển bước cho tới khi hoàn tất.
                  </small>
                </div>
              )}
            </>
          )}
          <form
            className="xp-question"
            onSubmit={(e) => {
              e.preventDefault();
              if (message.trim()) send(message);
            }}
          >
            <input
              type="search"
              className="wf-input wf-grow"
              aria-label="Câu hỏi"
              value={message}
              maxLength={220}
              placeholder={
                audience
                  ? "Nhập tình huống giả định…"
                  : "Hỏi về KPI hoặc mã phiếu…"
              }
              onChange={(e) => type(e.target.value)}
            />
            <button className="ts-btn ts-main" disabled={!message.trim()}>
              <Send size={16} />
              {audience ? "Soạn" : "Hỏi"}
            </button>
          </form>
        </section>
        <section className="wf-card wf-flush">
          <div className="wf-pad">
            <h3>Thử một câu hỏi</h3>
          </div>
          {(audience
            ? [
                "Xin chào, tôi cần tư vấn",
                "Cho tôi xin giá và mức chiết khấu",
                "Tôi cần hỗ trợ sau khi mua",
              ]
            : prompts
          ).map((x) => (
            <button key={x} className="wf-line" onClick={() => send(x)}>
              {x}
            </button>
          ))}
          <div className="wf-pad">
            <button
              className="wf-link"
              onClick={() =>
                nav({ tab: "hub", unit: "", q: "", metric: "", view: "" })
              }
            >
              Mở trung tâm điều hành →
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
