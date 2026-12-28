import { useState } from "react";
import { Check, Send } from "lucide-react";
import { get, put, useValue, type Hub } from "./state";
import { progress } from "./logic/inbox";
import { z } from "zod";

const examples: Record<string, string> = {
  Facebook:
    "Tôi muốn xem mẫu cửa Romadio cho căn hộ hướng Tây. Có màu Champagne không?",
  "Zalo OA":
    "Cho mình xin catalogue Gertio dòng cửa trượt và lịch hẹn showroom.",
  TikTok: "Mẫu tay nắm Cmech trong video có lắp cho cửa đang dùng không?",
  Email: "Tôi cần tư vấn bản vẽ mặt cắt Ponzio cho dự án biệt thự.",
};
const thread = z.object({
  stage: z.number().int().min(0).max(4),
  messages: z.array(z.string().max(500)).max(50),
});
export function parseChannel(raw: string | null | undefined) {
  if (raw === null) return { stage: 0, messages: [] };
  try {
    return raw ? thread.safeParse(JSON.parse(raw)).data : undefined;
  } catch {
    return undefined;
  }
}
export function ChannelSample({ channel, h }: { channel: string; h: Hub }) {
  const name = "vh.sample." + h.me.id + "." + channel;
  const stored = useValue(name);
  const item = parseChannel(stored);
  const [value, type] = useState("");
  const [error, warn] = useState("");
  if (!item)
    return <p role="alert">Chưa đọc được hội thoại trên máy. Tạm khóa ghi.</p>;
  if (channel === "Zalo cá nhân")
    return (
      <>
        <p>Mở Zalo từ hồ sơ khách. Chỉ ghi nhận kết quả sau khi trao đổi.</p>
        <a href={h.portable ? "business.html#crm-customers" : "/crm/customers"}>
          Mở danh sách khách hàng
        </a>
      </>
    );
  function update(stage: number, messages: string[]) {
    if (get(name) !== stored) {
      warn("Kênh vừa thay đổi ở thẻ khác. Kiểm tra lại.");
      return;
    }
    if (stage === 4 && !messages.length) {
      warn("Cần phản hồi khách trước khi hoàn thành.");
      return;
    }
    const data = thread.safeParse({ stage, messages });
    if (!data.success || !put(name, JSON.stringify(data.data))) {
      warn("Bộ nhớ đầy hoặc vượt 50 tin. Chưa lưu được.");
      return;
    }
    type("");
    warn("");
  }
  return (
    <>
      <small>Mô phỏng trên máy · Kênh chưa kết nối</small>
      <article>
        <b>Khách qua {channel}</b>
        <p>{examples[channel]}</p>
        <select
          aria-label="Trạng thái xử lý"
          value={item.stage}
          onChange={(e) => update(Number(e.target.value), item.messages)}
        >
          {progress.map((label, i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </select>
        {item.messages.map((text, i) => (
          <p key={i}>
            <Check /> {text}
          </p>
        ))}
      </article>
      <form
        className="vh-compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) update(3, [...item.messages, value.trim()]);
        }}
      >
        <textarea
          aria-label="Soạn phản hồi mẫu"
          maxLength={500}
          placeholder="Soạn phản hồi thử…"
          value={value}
          onChange={(e) => type(e.target.value)}
        />
        <button disabled={!value.trim()} className="vh-primary">
          <Send /> Gửi thử trên máy
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
