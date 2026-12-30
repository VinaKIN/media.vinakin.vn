import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { isChatbotSignIn } from "./suite-entry";
import { useLayoutEffect, useRef, useState } from "react";
import {
  AccessDialog,
  AccessFrame,
  PhonePanel,
} from "../modules/identity/AccessFrame";

// Keep the server's own input elements, autocomplete, error reporting and
// login and registration handlers. Never read a credential here.
function MarketingFields({ fields }: { fields: HTMLElement[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [help, showHelp] = useState(false);
  useLayoutEffect(() => {
    const host = box.current!;
    host.append(...fields);
    const forgot = host.querySelector(".lgfg");
    const recover = (event: Event) => {
      event.preventDefault();
      showHelp(true);
    };
    // Recovery is managed by company administrators. No password reset request is sent.
    forgot?.removeAttribute("onclick");
    forgot?.addEventListener("click", recover);
    return () => forgot?.removeEventListener("click", recover);
  }, [fields]);
  return (
    <>
      <div className="vi-marketing-fields" ref={box} />
      {help && (
        <AccessDialog title="Quên mật khẩu?" close={() => showHelp(false)}>
          <p>
            Hãy liên hệ quản trị viên Marketing để đặt lại mật khẩu. Bạn chỉ cần
            cung cấp tên đăng nhập hoặc email công việc.
          </p>
          <p>Không gửi mật khẩu hay mã xác nhận cho người hỗ trợ.</p>
          <button
            className="vi-primary"
            type="button"
            onClick={() => showHelp(false)}
          >
            Quay lại đăng nhập
          </button>
        </AccessDialog>
      )}
    </>
  );
}

export function mountMarketingLogin(home = false) {
  const modal = document.getElementById("loginMod");
  const old = modal?.querySelector<HTMLElement>(".lgx");
  if (!modal || !old) return;
  const fields = Array.from(
    old.querySelectorAll<HTMLElement>(
      ":scope > :is(.fg,.lgrow,#loginErr,.lgb)",
    ),
  );
  if (
    fields.length !== 6 ||
    !old.querySelector("#loginUser") ||
    !old.querySelector("#loginPin")
  )
    return;
  old.querySelector("#loginErr")?.setAttribute("role", "alert");
  const phone =
    location.protocol === "https:"
      ? new URL(home ? "./" : "index.html", location.href).href
      : undefined;
  const shell = document.createElement("div");
  shell.className = "vi-legacy";
  modal.append(shell);
  const root = createRoot(shell);
  flushSync(() =>
    root.render(
      <AccessFrame
        mode="marketing"
        phone={
          <PhonePanel text={phone && phone.length <= 213 ? phone : undefined} />
        }
      >
        <h1>Chào mừng trở lại!</h1>
        <p className="vi-intro">
          {isChatbotSignIn(location)
            ? "Đăng nhập Marketing cũ để tự quay lại Chatbot V10"
            : home ? "Đăng nhập để mở Bàn Làm Việc" : "CRM Marketing · Bản cũ"}
          {" · Chỉ dùng tài khoản mẫu."}
        </p>
        <MarketingFields fields={fields} />
      </AccessFrame>,
    ),
  );
  old.remove();
  modal.classList.add("vi-ready");
}
