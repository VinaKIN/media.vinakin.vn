import { useCallback, useEffect, useRef, useState } from "react";
import type { Seat, Snapshot, Command } from "../operations";

import {review,trial,roomKey,flush} from "./field";
import {roleOf} from "../operations";
const messages: Record<string, string> = {
  TIME_CLASH: "Khung giờ đã được sử dụng. Hãy chọn giờ khác.",
  NO_SHARE: "Cần đủ địa bàn, đồng ý trên Form và xác nhận khi gọi.",
  NO_DEALER: "Đã hết đại lý thử trong khu vực. Báo QLKD để phân công.",
  MISSING: "Vui lòng bổ sung thông tin trước khi giao lại.",
  NO_CONSENT: "Nhóm chưa có liên hệ đồng ý nhận tin qua kênh này.",
  STORAGE:
    "Không lưu được trên trình duyệt này. Kiểm tra dung lượng và quyền lưu dữ liệu trang web.",
  INVALID:
    "Kiểm tra thông tin liên hệ, nhu cầu và độ dài các trường (tối đa 240 ký tự).",
  FORBIDDEN: "Vai trò này không được thao tác trên hồ sơ.",
  DUPLICATE: "Đã có dữ liệu trùng. Kiểm tra tên, liên hệ và nhu cầu đã lưu.",
  STALE:
    "Có thay đổi từ thẻ khác. Đã yêu cầu tải lại dữ liệu. Kiểm tra trước khi tiếp tục.",
  CONFLICT:
    "Thông tin liên hệ hoặc mã thao tác bị xung đột. Kiểm tra lại dữ liệu.",
  LIMIT: "Vượt dung lượng cho phép. Chia nhỏ tệp để tiếp tục.",
  PORTAL: "Không nhận được xác nhận đúng từ cổng. Kiểm tra lại nhật ký.",
  DECISION: "Quyết định chưa hợp lệ. Kiểm tra lại phiên bản và người duyệt.",
};
async function api(route: string, body?: unknown, actor?:Seat): Promise<Snapshot> {
  try {
    return await review(route,body,actor);
  } catch (err) {
    throw Error(
      err instanceof Error && Object.hasOwn(messages, err.message)
        ? messages[err.message]
        : messages.INVALID,
    );
  }
}
export function useReview() {
  const [snapshot, set] = useState<Snapshot | null>(null),
    [error, report] = useState(""),
    [offline, disconnect] = useState(false),
    [saving, save] = useState(false);
  const generation = useRef(0),
    busy = useRef(false);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    const id = ++generation.current;
    try {
      const next = await api("/view");
      if (id === generation.current) {
        set(next);
        if(trial&&roleOf(next.seat)==="Sale")localStorage.setItem(roomKey+"last",next.seat);
        else if(trial)localStorage.removeItem(roomKey+"last");
        disconnect(false);
      }
    } catch {
      if (id === generation.current) disconnect(true);
    }
  }, []);
  useEffect(() => {
    const initial = setTimeout(refresh, 0);
    const tick = setInterval(() => {
      if (!document.hidden && !document.querySelector("dialog[open]"))
        void refresh();
    }, 20000);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(initial);
      clearInterval(tick);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  const seat=snapshot?.seat
  useEffect(()=>{
    if(!seat||roleOf(seat)!=="Sale")return
    const sync=()=>{void flush(seat).then(n=>{if(n)void refresh()}).catch(()=>{})}
    window.addEventListener("online",sync)
    const interval=setInterval(sync,30000)
    const first=setTimeout(sync,200)
    return ()=>{clearInterval(interval);clearTimeout(first);window.removeEventListener("online",sync)}
  },[seat,refresh])
  async function run(op: Command | Seat) {
    if (!snapshot || busy.current) return;
    busy.current = true;
    generation.current++;
    save(true);
    try {
      const result =
        typeof op === "string"
          ? await api("/seat", { seat: op })
          : await api("/run", {
              cmd: op,
              version: snapshot.version,
              key: crypto.randomUUID(),
            },snapshot.seat);
      set(result);
      disconnect(false);
      return result;
    } catch (e) {
      report(
        e instanceof Error && Object.values(messages).includes(e.message)
          ? e.message
          : "Chưa lưu được. Hãy kiểm tra dữ liệu trên trình duyệt trước khi thử lại.",
      );
    } finally {
      save(false);
      busy.current = false;
    }
    await refresh();
  }
  return {
    snapshot,
    error,
    offline,
    saving,
    refresh,
    run,
    dismiss: () => report(""),
  };
}
