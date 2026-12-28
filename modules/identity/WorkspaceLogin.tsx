"use client";

import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { AccessFrame, GoogleMark, PhonePanel } from "./AccessFrame";
import { CopyLink } from "./CopyLink";
import { phoneLink } from "./logic/access";

type Props = {
  domain?: string;
  origin?: string;
  back: string;
  inside: boolean;
  error: string;
};

export function WorkspaceLogin({ domain, origin, back, inside, error }: Props) {
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    const reset = () => {
      busy.current = false;
      setSending(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  return (
    <AccessFrame
      phone={<PhonePanel text={domain ? phoneLink(origin) : undefined} />}
    >
      <div className="vi-emblem">
        <ShieldCheck size={32} />
      </div>
      <h1>Chào mừng trở lại!</h1>
      {error && (
        <p className="vi-error" role="alert">
          {error}
        </p>
      )}
      {!domain || !origin ? (
        <p role="alert" className="vi-error">
          Chưa cấu hình đăng nhập. Vui lòng liên hệ quản trị viên.
        </p>
      ) : inside ? (
        <>
          <p className="vi-intro">
            Google không hỗ trợ đăng nhập trong ứng dụng này. Hãy mở liên kết
            bằng Chrome hoặc Safari.
          </p>
          <CopyLink />
        </>
      ) : (
        <>
          <p className="vi-intro">
            Dùng tài khoản Google Workspace của công ty{" "}
            <strong>@{domain}</strong> để vào VinaKIN.
          </p>
          <form
            method="post"
            action="/api/auth/start"
            onSubmit={(event) => {
              if (busy.current) {
                event.preventDefault();
                return;
              }
              busy.current = true;
              setSending(true);
            }}
          >
            <input type="hidden" name="ve" value={back} />
            <button
              className="vi-primary"
              disabled={sending}
              aria-busy={sending}
            >
              <span className="vi-g">
                <GoogleMark />
              </span>
              {sending ? "Đang chuyển đến Google…" : "Đăng nhập bằng Google"}
            </button>
          </form>
          <p className="vi-bottom">
            Tài khoản cần được quản trị viên cấp quyền trước khi sử dụng.
          </p>
        </>
      )}
    </AccessFrame>
  );
}
