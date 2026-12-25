"use client";
// Gửi một lệnh cần quyền: giữ việc đang làm, hỏi mã 6 số khi máy chủ đòi, rồi làm tiếp.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { auth, is, message } from "./client";

export function Box({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="id-dialog" aria-label={title} onCancel={(e) => (e.preventDefault(), close())}>
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}

export function useCommands<C>(action: string, load: () => Promise<void>, closed: () => void) {
  const router = useRouter();
  const [waiting, setWaiting] = useState<C>();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, hold] = useState(false);
  async function run(command: C) {
    if (busy) return;
    hold(true);
    setError("");
    setDone("");
    try {
      const { result } = await auth<{ result?: string }>(action, command);
      setWaiting(undefined);
      closed();
      setDone(result === "PENDING" ? "Đã gửi. Có hiệu lực khi Giám đốc xác nhận." : "Đã lưu.");
      await load();
      // Số việc chờ ở thanh trên do máy chủ vẽ.
      router.refresh();
    } catch (e) {
      if (is(e, "REAUTH_REQUIRED")) setWaiting(() => command);
      else {
        setError(message(e));
        if (is(e, "CONFLICT")) {
          setWaiting(undefined);
          closed();
          await load();
        }
      }
    } finally {
      hold(false);
    }
  }
  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code")).trim();
    const command = waiting;
    if (busy || !command) return;
    hold(true);
    setError("");
    let ok = false;
    try {
      await auth("confirm", { code });
      ok = true;
    } catch (x) {
      setError(message(x));
    } finally {
      hold(false);
    }
    if (ok) {
      setWaiting(undefined);
      await run(command);
    }
  }
  const reset = () => {
    setWaiting(undefined);
    setError("");
  };
  const problem = (
    <p role="alert" className="id-error" hidden={!error}>
      {error}
    </p>
  );
  const dialog = (title: string, children: ReactNode) => {
    const close = () => {
      reset();
      closed();
    };
    return (
      <Box title={title} close={close}>
        {!!waiting && (
          <form onSubmit={(e) => void confirm(e)}>
            <p>Việc này cần xác nhận. Nhập mã 6 số trên điện thoại, hoặc một mã dự phòng. Chưa cài thì vào trang Tài khoản để cài.</p>
            <label>
              Mã xác nhận
              <input name="code" autoComplete="one-time-code" minLength={6} maxLength={80} required autoFocus />
            </label>
            <button disabled={busy}>Xác nhận và làm tiếp</button>
          </form>
        )}
        <div hidden={!!waiting}>{children}</div>
        {problem}
        <button type="button" className="id-second" onClick={close}>
          Đóng
        </button>
      </Box>
    );
  };
  return { run, busy, error, done, problem, dialog, setError };
}
