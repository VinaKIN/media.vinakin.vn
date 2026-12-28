"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  CircleHelp,
  LockKeyhole,
  Moon,
  ScanLine,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { qrPath } from "../../lib/group/qr";

export function Brand({ portable = false }: { portable?: boolean }) {
  return (
    <div className="vi-brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={(portable ? "" : "/") + "assets/logo/vinakin-logo.svg"}
        alt=""
        width="43"
        height="38"
      />
      <span>VinaKIN</span>
      <b>ID</b>
    </div>
  );
}

export function AccessDialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className="vi-dialog" aria-label={title} onCancel={close}>
      <div className="vi-row">
        <h2>{title}</h2>
        <button
          type="button"
          className="vi-icon"
          aria-label="Đóng"
          onClick={close}
        >
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function GoogleMark() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <path
        fill="#4285f4"
        d="M22.7 12.3q0-1.1-.2-2.1H12v4.2h6.1a5.2 5.2 0 0 1-2.3 3.5v2.8h3.6q3.3-3 3.3-8.4"
      />
      <path
        fill="#34a853"
        d="M12 23q4.5 0 7.4-2.3l-3.6-2.8q-1.6 1-3.8 1c-3 0-5.4-1.9-6.3-4.6H2v2.8A11 11 0 0 0 12 23"
      />
      <path
        fill="#fbbc05"
        d="M5.7 14.3a7 7 0 0 1 0-4.6V6.9H2a11 11 0 0 0 0 10.2z"
      />
      <path
        fill="#ea4335"
        d="M12 5.2q2.7 0 4.7 1.8l3.2-3.1A11.3 11.3 0 0 0 2 6.9l3.7 2.8C6.6 7 9 5.2 12 5.2"
      />
    </svg>
  );
}

export function PhonePanel({
  text,
  preview = false,
  children,
}: {
  text?: string;
  preview?: boolean;
  children?: ReactNode;
}) {
  const image = text ? qrPath(text) : null;
  return (
    <aside className="vi-phone">
      <h2>
        {!image
          ? "Tài khoản VinaKIN"
          : preview
            ? "Đăng nhập bằng mã QR"
            : "Mở trên điện thoại"}
      </h2>
      <p>
        {!image
          ? "Liên hệ quản trị viên nếu bạn cần được cấp tài khoản hoặc thay đổi quyền truy cập."
          : preview
            ? "Quét mã để xem hướng dẫn hoặc thử xác nhận ngay trên màn hình này."
            : "Quét mã bằng camera để mở trang đăng nhập trên điện thoại."}
      </p>
      {image ? (
        <div className="vi-code">
          <svg
            viewBox={"0 0 " + image.size + " " + image.size}
            aria-label={
              preview
                ? "Mã QR hướng dẫn thử"
                : "Mã QR mở trang đăng nhập trên điện thoại"
            }
            role="img"
            shapeRendering="crispEdges"
          >
            <path d={image.path} fill="#0b2545" />
          </svg>
        </div>
      ) : (
        <div className="vi-shield">
          <ShieldCheck size={78} strokeWidth={1.35} />
        </div>
      )}
      {children ?? (
        <span className="vi-note">
          <LockKeyhole size={16} />
          {image
            ? "Mỗi thiết bị đăng nhập riêng"
            : "Chỉ dành cho người được cấp quyền"}
        </span>
      )}
    </aside>
  );
}

function watchTheme(update: () => void) {
  const changes = new MutationObserver(update);
  changes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-vk-first"],
  });
  return () => changes.disconnect();
}

function readTheme() {
  const { theme, vkFirst } = document.documentElement.dataset;
  return (theme ?? vkFirst) === "dark";
}

export function AccessFrame({
  children,
  phone,
  mode = "workspace",
}: {
  children: ReactNode;
  phone?: ReactNode;
  mode?: "workspace" | "marketing" | "preview";
}) {
  const systemDark = useSyncExternalStore(watchTheme, readTheme, () => false);
  const [choice, toggle] = useState<boolean>();
  const dark = choice ?? systemDark;
  const [help, setHelp] = useState(false);
  const [mobile, setMobile] = useState(false);
  const theme = dark ? "Bật giao diện sáng" : "Bật giao diện tối";
  return (
    <div className="vi-page" data-tone={dark ? "night" : "day"}>
      <header className="vi-top">
        <Brand portable={mode !== "workspace"} />
        <div>
          <button
            className="vi-icon"
            aria-label={theme}
            title={theme}
            type="button"
            onClick={() => toggle(!dark)}
          >
            {dark ? <Sun size={20} /> : <Moon size={19} />}
          </button>
          <button
            className="vi-help"
            type="button"
            onClick={() => setHelp(true)}
          >
            <CircleHelp size={19} />
            Trợ giúp
          </button>
        </div>
      </header>
      <div className="vi-main">
        <div
          className={
            "vi-card" +
            (phone ? "" : " vi-single") +
            (mobile && phone ? " vi-show-phone" : "")
          }
        >
          <section className="vi-form">{children}</section>
          {phone}
          {phone && (
            <button
              className="vi-mobile vi-link"
              type="button"
              aria-expanded={mobile}
              onClick={() => setMobile(!mobile)}
            >
              {mobile ? (
                <>
                  <ArrowLeft size={17} />
                  Quay lại đăng nhập
                </>
              ) : (
                <>
                  <ScanLine size={19} />
                  Xem mã QR
                </>
              )}
            </button>
          )}
        </div>
      </div>
      <footer>
        © 2026 VinaKIN Group{mode === "preview" && " · Dữ liệu giả định"}
      </footer>
      {help && (
        <AccessDialog title="Trợ giúp đăng nhập" close={() => setHelp(false)}>
          {mode === "preview" ? (
            <>
              <h3>Cách thử</h3>
              <p>
                Chọn Tiếp tục, dùng mật khẩu mẫu đã điền sẵn rồi mở thư mẫu để
                lấy mã 6 số. Chọn Thử quét mã nếu muốn xem bước xác nhận bằng
                điện thoại.
              </p>
              <p>
                Chỉ dùng thông tin mẫu. Không có thư gửi ra ngoài và không tạo
                phiên thật.
              </p>
            </>
          ) : (
            <>
              <h3>Chưa có quyền truy cập?</h3>
              <p>
                Liên hệ quản trị viên công ty để kiểm tra tài khoản và vai trò
                đã được cấp.
              </p>
              <h3>Không đăng nhập được?</h3>
              <p>
                {mode === "workspace"
                  ? "Mở trang bằng Chrome hoặc Safari. Chọn đúng tài khoản Google Workspace của công ty."
                  : "Kiểm tra tên đăng nhập và phím Caps Lock. Chọn Quên mật khẩu nếu bạn cần hỗ trợ đặt lại."}
              </p>
            </>
          )}
          <button
            className="vi-primary"
            type="button"
            onClick={() => setHelp(false)}
          >
            Đã hiểu
          </button>
        </AccessDialog>
      )}
    </div>
  );
}
