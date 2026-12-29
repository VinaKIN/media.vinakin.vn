"use client";

import { useState, useRef, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { AccessFrame } from "./AccessFrame";

const hints: Record<string, string> = {
  sent: "Đã chuyển thư xác nhận tới kênh gửi của công ty. Mã có hiệu lực 5 phút.",
  wait: "Hãy chờ đủ 30 giây từ lần cấp mã gần nhất rồi gửi lại.",
  wrong: "Mã chưa đúng. Hãy dùng mã trong thư mới nhất.",
  expired: "Mã hoặc yêu cầu đã hết hạn. Hãy gửi lại mã hoặc đăng nhập lại.",
  blocked: "Bạn đã nhập sai 5 lần. Chờ 5 phút rồi yêu cầu mã mới.",
  failed: "Chưa gửi được thư. Thử lại sau 30 giây hoặc liên hệ quản trị viên.",
  unavailable: "Chưa thể gửi thư. Vui lòng liên hệ quản trị viên.",
};
export function FirstAccess({ token, status }: { token: string; status: string }) {
  const [note, setNote] = useState(hints[status] || hints.expired);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(status === "sent" || status === "failed" ? 30 : 0);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!wait) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);
  async function submit(e: FormEvent, resend = false) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/" + (resend ? "first-send" : "first-verify"), {
        method: "POST", headers: { "Content-Type": "application/json", "x-vk-csrf": token },
        body: JSON.stringify(resend ? {} : { code: field.current?.value }),
      });
      const data = await res.json();
      if (res.ok && data.back) {
        window.location.replace(data.back);
        return;
      }
      if (field.current) field.current.value = "";
      setNote(hints[data.result] || (res.status === 429 ? hints.wait : hints.expired));
      if (resend && ["sent","failed"].includes(data.result)) setWait(30);
    } catch {
      setNote(hints.unavailable);
    } finally {
      setBusy(false);
    }
  }
  return <AccessFrame>
    <h1>Xác nhận lần đầu</h1>
    <p className="vi-intro">Mở hộp thư Google công ty và nhập mã 6 số. Không chia sẻ mã với người khác.</p>
    <form onSubmit={submit}>
      <label htmlFor="first-code">Mã xác nhận</label>
      <div className="vi-input"><input id="first-code" ref={field} type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} pattern="[0-9]{6}" aria-describedby="first-status" /></div>
      <p role="status" id="first-status">{note}</p>
      <button className="vi-primary" disabled={busy}>Xác nhận và vào hệ thống</button>
      <button type="button" className="vi-secondary" onClick={(e) => void submit(e, true)} disabled={busy || !!wait}>
        {wait ? "Gửi lại sau " + wait + " giây" : "Gửi lại mã"}
      </button>
    </form>
    <Link className="vi-link" href="/dang-nhap" prefetch={false}>Đăng nhập lại</Link>
  </AccessFrame>;
}
