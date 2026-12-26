import { useState } from "react";
import { answerPeriod, unresolvedQuestions } from "./logic/period-messages";
import { period, stamp, endMonth } from "./logic/calendar";
import { Grid, useHr } from "./ui";

export function PeriodQuestions() {
  const { db, month, me, save, busy, today, show } = useHr(),
    p = db.periods[month];
  const hr = answerPeriod(db, me.id, today);
  const [day, choose] = useState(month + "-01"),
    [text, edit] = useState(""),
    [reply, setReply] = useState("");
  const messages = (db.periodMessages ?? []).filter(
    (x) => (x.month === month || x.target === month) && (hr || x.employee === me.id),
  );
  const source = messages.find((x) => x.id === reply);
  const pending = unresolvedQuestions(db, month).filter((x) => hr || x.employee === me.id);
  const mine = p?.rows.some((x) => x.id === me.id);
  const prior = db.invalidations?.findLast((x) => x.month === month);
  const after = source?.after ?? !!p?.locked;
  if (!mine && !hr && !messages.length) return null;
  return (
    <>
      {!p && prior && (
        <p className="h-warn">
          Dữ liệu công đã thay đổi sau lần gửi trước. Cần kiểm tra và gửi xác nhận lại.
        </p>
      )}
      {p && !p.locked && p.deadline && (
        <small>
          Hạn trả lời {stamp(p.deadline)} ·{" "}
          {p.deadline < today && p.confirmed.length !== p.rows.length
            ? "Hết hạn, chưa phản hồi đủ. Vẫn chờ xác nhận."
            : "Không tự xác nhận khi hết hạn."}
        </small>
      )}
      {(mine || !!messages.length) && (
        <details className="vk-options">
          <summary>
            {p?.locked ? "Phát sinh sau khóa" : "Thắc mắc phiếu công"} · {pending.length} chờ trả lời ·{" "}
            {messages.length} ghi nhận
          </summary>
          <div className="h-stack">
            {!!messages.length && (
              <Grid
                heads={["Ngày công", "Người ghi", "Nội dung", "Xử lý"]}
                rows={messages.map((x) => [
                  <button
                    key={x.id}
                    className="h-link"
                    onClick={() => show({ type: "day", day: x.day, employee: x.employee })}
                  >
                    {stamp(x.day)}
                  </button>,
                  x.by,
                  x.text,
                  x.reply ? (
                    "Đã trả lời"
                  ) : messages.some((y) => y.reply === x.id) ? (
                    "Đã phản hồi"
                  ) : hr ? (
                    <button
                      key={x.id}
                      onClick={() => {
                        setReply(x.id);
                        edit("");
                      }}
                    >
                      Trả lời
                    </button>
                  ) : (
                    "Chờ Nhân sự"
                  ),
                ])}
              />
            )}
            {(mine || source) && (
              <>
                {source ? (
                  <div className="h-wrap">
                    Trả lời {source.employee} · {stamp(source.day)}
                    <button
                      onClick={() => {
                        setReply("");
                        edit("");
                      }}
                    >
                      Hủy trả lời
                    </button>
                  </div>
                ) : (
                  <label>
                    Ngày cần đối chiếu
                    <input
                      type="date"
                      min={month + "-01"}
                      max={endMonth(month)}
                      value={day}
                      onChange={(e) => choose(e.target.value)}
                    />
                  </label>
                )}
                {after ? (
                  <small>
                    Ghi riêng tại kỳ {period(today)} để xử lý. Giữ nguyên công đã chốt và tệp đã xuất.
                  </small>
                ) : (
                  !source && <small>Nếu đã xác nhận, bạn sẽ cần xác nhận lại sau khi nhận trả lời.</small>
                )}
                <label>
                  Nội dung *<textarea maxLength={500} value={text} onChange={(e) => edit(e.target.value)} />
                </label>
                <button
                  className="h-main"
                  disabled={busy || !text.trim() || !day}
                  onClick={async () => {
                    const saved = await save(
                      {
                        action: "inquiry",
                        month: source?.month ?? month,
                        day: source?.day ?? day,
                        text,
                        reply: source?.id,
                        target: after ? period(today) : undefined,
                      },
                      "Đã ghi nhận.",
                      true,
                    );
                    if (saved) {
                      edit("");
                      setReply("");
                    }
                  }}
                >
                  {source ? "Gửi trả lời" : after ? "Ghi phát sinh" : "Gửi thắc mắc"}
                </button>
              </>
            )}
          </div>
        </details>
      )}
    </>
  );
}
