import { useEffect, useRef, useState, type ReactNode } from "react";
import { marketingEntry } from "../../shared/shell/marketing-entry";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MailCheck,
  RotateCw,
  ScanLine,
  Smartphone,
} from "lucide-react";
import {
  AccessFrame,
  AccessDialog,
  GoogleMark,
  PhonePanel,
  Brand,
} from "./AccessFrame";
import {
  codeDigits,
  checkSample,
  maskAddress,
  type SampleCode,
} from "./logic/access";

// Offline walk-through only. Never mount this component on an authentication route.
const example = "minhan@example.test";
const lifetime = 5 * 60 * 1000;
function sample(): SampleCode {
  const digits = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1000000,
  ).padStart(6, "0");
  return { digits, expires: Date.now() + lifetime };
}
const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");

function Letter({ sample, fill }: { sample: SampleCode; fill: () => void }) {
  const [copied, note] = useState("");
  return (
    <div className="vi-letter">
      <Brand portable />
      <h3>Mã xác nhận đăng nhập</h3>
      <p>Xin chào,</p>
      <p>
        Bạn vừa yêu cầu đăng nhập VinaKIN ID. Nhập mã sau trong vòng 5 phút.
      </p>
      <div className="vi-ticket">
        <strong>{sample.digits}</strong>
        <button
          type="button"
          aria-label="Sao chép mã mẫu"
          className="vi-icon"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(sample.digits);
              note("Đã sao chép mã mẫu.");
            } catch {
              note("Hãy chọn Điền mã để dùng mã này.");
            }
          }}
        >
          <Copy size={18} />
        </button>
      </div>
      <span role="status">{copied}</span>
      <p>
        Yêu cầu lúc{" "}
        <b>
          {new Date(sample.expires - lifetime).toLocaleTimeString("vi-VN", {
            timeZone: "Asia/Ho_Chi_Minh",
          })}
        </b>{" "}
        (giờ Việt Nam) · Thiết bị mẫu
      </p>
      <p>
        Không chia sẻ mã với bất kỳ ai. Nếu bạn không yêu cầu đăng nhập, hãy bỏ
        qua thư và báo quản trị viên.
      </p>
      <button type="button" className="vi-primary" onClick={fill}>
        Điền mã vào biểu mẫu <ArrowRight size={18} />
      </button>
    </div>
  );
}

function Verify({
  email,
  cancel,
  finish,
}: {
  email: string;
  cancel: () => void;
  finish: () => void;
}) {
  const [code, setCode] = useState(sample);
  const [now, tick] = useState(() => Date.now());
  const [value, enter] = useState("");
  const [message, warn] = useState("");
  const [letter, show] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    const timer = window.setInterval(() => tick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((code.expires - now) / 1000));
  const wait = Math.max(0, seconds - lifetime / 1000 + 30);
  function resend() {
    if (wait > 0) return;
    let fresh = sample();
    if (fresh.digits === code.digits)
      fresh = {
        ...fresh,
        digits: String((Number(code.digits) + 1) % 1000000).padStart(6, "0"),
      };
    setCode(fresh);
    tick(Date.now());
    enter("");
    warn("");
    show(true);
  }
  return (
    <div className="vi-center">
      <div className="vi-emblem">
        <MailCheck size={32} />
      </div>
      <h1>Xác thực tài khoản</h1>
      <p className="vi-intro">
        Nhập 6 chữ số trong thư mẫu dành cho{" "}
        <strong>{maskAddress(email)}</strong>.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const result = checkSample(code, value, Date.now());
          if (result === "ok") return finish();
          warn(
            result === "expired"
              ? "Mã đã hết hạn."
              : result === "wrong"
                ? "Mã chưa đúng. Hãy kiểm tra lại thư mẫu."
                : "Vui lòng nhập đủ 6 chữ số.",
          );
          field.current?.select();
        }}
      >
        <div className="vi-otp">
          <input
            ref={field}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            value={value}
            aria-label="Mã xác nhận mẫu gồm 6 chữ số"
            aria-describedby="vi-status"
            onChange={(e) => {
              enter(codeDigits(e.target.value));
              warn("");
            }}
          />
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              className={
                i === Math.min(5, value.length) ? "vi-next" : undefined
              }
              aria-hidden="true"
            >
              {value[i]}
            </span>
          ))}
        </div>
        <p
          id="vi-status"
          role="status"
          className={!seconds || message ? "vi-error" : ""}
        >
          {!seconds
            ? "Mã đã hết hạn. Hãy lấy mã mới."
            : message || "Mã còn hiệu lực " + clock(seconds)}
        </p>
        <button
          type="button"
          className="vi-secondary"
          onClick={() => show(true)}
          disabled={!seconds}
        >
          <Mail size={18} />
          Xem thư mẫu
        </button>
        <button className="vi-primary" disabled={!seconds}>
          Xác thực <ArrowRight size={18} />
        </button>
      </form>
      <div className="vi-row">
        <button className="vi-link" type="button" onClick={cancel}>
          <ArrowLeft size={16} />
          Quay lại
        </button>
        <button
          className="vi-link"
          type="button"
          disabled={!!wait}
          onClick={resend}
        >
          <RotateCw size={15} />
          {wait ? "Gửi lại sau " + wait + "s" : "Tạo mã mới"}
        </button>
      </div>
      {letter && (
        <AccessDialog title="Thư xác nhận mẫu" close={() => show(false)}>
          <Letter
            sample={code}
            fill={() => {
              enter(code.digits);
              warn("");
              show(false);
              requestAnimationFrame(() => field.current?.focus());
            }}
          />
        </AccessDialog>
      )}
    </div>
  );
}

type Info = "mobile" | "google" | "forgot" | "register";
function Option({
  name,
  close,
  finish,
}: {
  name: Info;
  close: () => void;
  finish: () => void;
}) {
  const choices: Record<Info, [string, ReactNode, string]> = {
    mobile: [
      "Xác nhận trên điện thoại",
      <Smartphone key="phone" size={30} />,
      "Đây là yêu cầu mẫu trên trình duyệt máy tính. Chỉ xác nhận khi chính bạn vừa yêu cầu đăng nhập.",
    ],
    google: [
      "Google Workspace",
      <GoogleMark key="google" />,
      "Trên hệ thống nội bộ, bạn sẽ chọn tài khoản công ty tại Google. Tại đây bạn có thể thử bước xác nhận bằng email mẫu.",
    ],
    forgot: [
      "Quên mật khẩu?",
      <KeyRound key="key" size={29} />,
      "Hãy liên hệ quản trị viên công ty để được hỗ trợ đặt lại mật khẩu. Trong bản thử, mật khẩu mẫu đã được điền sẵn.",
    ],
    register: [
      "Yêu cầu cấp tài khoản",
      <Mail key="mail" size={29} />,
      "Liên hệ quản trị viên và cung cấp họ tên, email công ty, bộ phận và vai trò cần dùng. Quản trị viên sẽ kiểm tra và cấp quyền theo quy định.",
    ],
  };
  const [title, icon, details] = choices[name];
  return (
    <AccessDialog title={title} close={close}>
      <div className="vi-emblem">{icon}</div>
      <p>{details}</p>
      {name === "mobile" || name === "google" ? (
        <>
          <button type="button" className="vi-primary" onClick={finish}>
            {name === "mobile" ? "Xác nhận đăng nhập mẫu" : "Thử với email mẫu"}
          </button>
          <button className="vi-secondary" type="button" onClick={close}>
            Hủy
          </button>
        </>
      ) : (
        <button type="button" className="vi-primary" onClick={close}>
          Quay lại đăng nhập
        </button>
      )}
    </AccessDialog>
  );
}

export function LoginPreview() {
  const [step, go] = useState<"email" | "password" | "verify" | "done">(
    "email",
  );
  const [info, dialog] = useState<Info>();
  const [email, edit] = useState(example);
  const [error, warn] = useState("");
  const [visible, reveal] = useState(false);
  const [mobile, phone] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const password = step === "password";
  const back = () => {
    go("email");
    dialog(undefined);
    reveal(false);
    warn("");
  };
  useEffect(() => {
    if (step === "done") done.current?.focus();
  }, [step]);
  if (step === "verify")
    return (
      <AccessFrame mode="preview">
        <Verify email={email} finish={() => go("done")} cancel={back} />
      </AccessFrame>
    );
  if (step === "done")
    return (
      <AccessFrame mode="preview">
        <div className="vi-center">
          <div className="vi-emblem">
            <Check size={34} />
          </div>
          <h1 ref={done} tabIndex={-1}>
            Chào mừng đến VinaKIN
          </h1>
          <p className="vi-intro">
            Chọn ứng dụng để xem dữ liệu giả định. Không có phiên đăng nhập thật
            được tạo.
          </p>
          <a className="vi-primary" href="home.html">
            Mở Bàn Làm Việc <ArrowRight size={18} />
          </a>
          <a className="vi-secondary" href={marketingEntry(true)}>
            CRM Marketing <ArrowRight size={18} />
          </a>
          <a className="vi-secondary" href="business.html">
            CRM Kinh doanh <ArrowRight size={18} />
          </a>
          <button type="button" className="vi-link" onClick={back}>
            Quay lại đăng nhập
          </button>
        </div>
      </AccessFrame>
    );
  return (
    <AccessFrame
      mode="preview"
      phone={
        <PhonePanel
          preview
          text={
            "VinaKIN ID | Mau thu ngoai tuyen " +
            (mobile + 1) +
            ". Chon Thu quet ma tren man hinh. Khong nhap mat khau that."
          }
        >
          <button
            type="button"
            className="vi-link vi-scan"
            onClick={() => dialog("mobile")}
          >
            <ScanLine size={18} />
            Thử quét mã
          </button>
          <button
            type="button"
            className="vi-link vi-refresh"
            onClick={() => phone((n) => n + 1)}
          >
            <RotateCw size={15} />
            Làm mới mã
          </button>
        </PhonePanel>
      }
    >
      <h1>Chào mừng trở lại!</h1>
      <p className="vi-intro">
        Đăng nhập để tiếp tục với <b>VinaKIN ID</b>.
      </p>
      <form
        autoComplete="off"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (password) {
            go("verify");
            return;
          }
          if (
            !/^[a-z0-9][a-z0-9._+-]{0,39}@example\.test$/i.test(email.trim())
          ) {
            warn("Chỉ dùng địa chỉ mẫu có đuôi @example.test.");
            field.current?.focus();
            return;
          }
          edit(email.trim());
          warn("");
          go("password");
        }}
      >
        <div className="vi-row">
          <label htmlFor="vi-mail">Email công việc</label>
          {password && (
            <button
              className="vi-link"
              type="button"
              onClick={() => {
                back();
                requestAnimationFrame(() => field.current?.focus());
              }}
            >
              Đổi tài khoản
            </button>
          )}
        </div>
        <div className="vi-input">
          <Mail size={19} />
          <input
            id="vi-mail"
            ref={field}
            inputMode="email"
            spellCheck={false}
            autoComplete="off"
            type="text"
            value={email}
            placeholder={example}
            readOnly={password}
            onChange={(e) => {
              edit(e.target.value);
              warn("");
            }}
          />
        </div>
        {error && (
          <p className="vi-error" role="alert">
            {error}
          </p>
        )}
        {password && (
          <>
            <div className="vi-row">
              <label htmlFor="vi-pass">Mật khẩu mẫu</label>
              <button
                type="button"
                className="vi-link"
                onClick={() => dialog("forgot")}
              >
                Quên mật khẩu?
              </button>
            </div>
            <div className="vi-input">
              <KeyRound size={18} />
              <input
                id="vi-pass"
                readOnly
                type={visible ? "text" : "password"}
                autoComplete="off"
                value="Dữ liệu mẫu"
              />
              <button
                type="button"
                aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="vi-icon"
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </>
        )}
        <button className="vi-primary">
          {password ? "Đăng nhập" : "Tiếp tục"} <ArrowRight size={19} />
        </button>
      </form>
      <div className="vi-or">hoặc</div>
      <button
        type="button"
        className="vi-secondary"
        onClick={() => dialog("google")}
      >
        <GoogleMark />
        Tiếp tục với Google
      </button>
      <p className="vi-bottom">
        Chưa có tài khoản?{" "}
        <button
          className="vi-link"
          type="button"
          onClick={() => dialog("register")}
        >
          Yêu cầu cấp quyền
        </button>
      </p>
      {info && (
        <Option
          name={info}
          close={() => dialog(undefined)}
          finish={() => {
            edit(example);
            dialog(undefined);
            go(info === "mobile" ? "done" : "verify");
          }}
        />
      )}
    </AccessFrame>
  );
}
