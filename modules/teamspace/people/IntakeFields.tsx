import { DraftAssist } from "./Assist";
import { InputCatalog } from "./Catalog";
import { useState } from "react";
import {
  FileSpreadsheet,
  Mail,
  Copy,
  Phone,
  ContactRound,
  GraduationCap,
  HeartPulse,
  BriefcaseBusiness,
} from "lucide-react";
import {
  phoneKey,
  intakeFields,
  intakeDetails,
  checkPeople,
  missingApplication,
  type IntakeField,
} from "../logic/intake";
import type { Row } from "../logic/directory";
import type { Values } from "../logic/inputs";
import { useDesk, Popup, dt } from "./Desk";

export const formDetails = (data: FormData) =>
  Object.fromEntries(
    intakeDetails.map((f) => [f.key, String(data.get(f.key) ?? "").trim()]),
  );
const icons: Record<string, typeof Mail> = {
  "Thông tin bổ sung": ContactRound,
  "Thông tin nhận việc": BriefcaseBusiness,
  "Liên hệ": ContactRound,
  "Ứng tuyển": GraduationCap,
  "Liên hệ khẩn cấp": HeartPulse,
};
function inputGroups(fields: IntakeField[]) {
  return [...new Set(fields.map((f) => f.group))].map((group) => ({
    group,
    items: fields.filter((f) => f.group === group),
    Icon: icons[group],
  }));
}

export function IntakeFields({ p, errors = {} }: { p?: Row; errors?: Values }) {
  const { book, today } = useDesk();
  const [phone, enter] = useState(p?.info.details?.phone ?? "");
  const duplicate =
    phone &&
    Object.entries(book.directory?.profiles ?? {}).some(
      ([code, r]) => code !== p?.id && r.details?.phone === phoneKey(phone),
    );
  const fields = intakeFields(book, today).filter(
    (f) =>
      !p ||
      f.group !== "Thông tin nhận việc" ||
      (!p.shift && f.key === "shift") ||
      (p.branch === "Chưa xác định" &&
        !p.info.orders.length &&
        f.key === "branch"),
  );
  return (
    <>
      {inputGroups(fields).map(({ group, items, Icon }) => (
        <section className="pp-all pi-section" key={group}>
          <h3>
            <Icon size={18} />
            {group}
          </h3>
          {group === "Ứng tuyển" && (
            <small>
              Thông tin lúc ứng tuyển được lưu riêng. Loại hợp đồng dự kiến chưa
              có hiệu lực.
            </small>
          )}
          {group === "Liên hệ" && (
            <small>
              Bỏ trống tình trạng để tự xác định theo email cơ quan. Việc khai
              email không thay đổi tài khoản đăng nhập.
            </small>
          )}
          <div className="pp-fields">
            {items.map((f) => {
              const err = errors[f.key];
              const props = {
                name: f.key,
                defaultValue:
                  f.key === "emailStatus" &&
                  ["Đã cấp", "Chờ cấp"].includes(
                    p?.info.details?.emailStatus ?? "",
                  )
                    ? ""
                    : (p?.info.extra?.[f.key] ??
                      p?.info.details?.[f.key] ??
                      ""),
                required: !f.optional,
                "aria-invalid": !!err,
                "aria-describedby": err ? "pi-" + f.key : undefined,
                "aria-label": f.label,
              };
              return (
                <InputCatalog key={f.key} field={f}>
                  <label>
                    <span>
                      {f.label}
                      {!f.optional && " *"}
                    </span>
                    {f.options ? (
                      <select {...props}>
                        <option value="">
                          {f.key === "shift"
                            ? "Chờ xếp ca"
                            : f.key === "emailStatus"
                              ? "Tự xác định theo địa chỉ email"
                              : "Chọn " + f.label.toLowerCase()}
                        </option>
                        {Object.entries(f.options)
                          .filter(([k]) => k)
                          .map(([k, title]) => (
                            <option key={k} value={k}>
                              {title}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <input
                        {...props}
                        onChange={
                          f.key === "phone"
                            ? (e) => enter(e.target.value)
                            : undefined
                        }
                        list={"px-" + f.key}
                        type={f.input ?? f.type ?? "text"}
                        maxLength={100}
                        placeholder={
                          f.input === "tel"
                            ? "0… hoặc +84…"
                            : f.key === "workEmail"
                              ? "Chờ cấp nếu để trống"
                              : ""
                        }
                      />
                    )}
                    {f.key === "phone" && duplicate && (
                      <small role="status">
                        Số đã có ở hồ sơ khác. Kiểm tra trước khi dùng chung.
                      </small>
                    )}
                    {err && (
                      <small className="ts-error" id={"pi-" + f.key}>
                        {err}
                      </small>
                    )}
                  </label>
                </InputCatalog>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
export function NewEmployee({ close, saving }: { close: () => void; saving: boolean }) {
  const { book, today, save, go } = useDesk();
  const [switching, ask] = useState(false);
  const excel = () => go({ tab: "list", excel: "list" });
  const [errors, setErrors] = useState<Values>({});
  function submit(data: FormData) {
    const values = Object.fromEntries(
      Array.from(data, ([k, v]) => [k, String(v)]),
    );
    const check = checkPeople(book, [values], today);
    setErrors(check.issues[0]);
    if (check.ok) void save("", { kind: "import", rows: [values] });
    else
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            "dialog[open] .pi-section [aria-invalid=true]",
          )
          ?.focus(),
      );
  }
  return (
    <Popup
      close={close}
      title="Thêm nhân viên"
      saving={saving}
      label="Lưu hồ sơ"
      submit={submit}
    >
      <div className="pp-all pp-info">
        Hồ sơ vào hàng chờ tiếp nhận. Điền các ô có dấu * và ít nhất một trong
        hai trường chức danh, vị trí. Chỉ dùng dữ liệu giả định.
      </div>
      <div className="pp-all px-entry">
        <div>
          <b>Thêm một nhân viên</b>
          <small>Điền hồ sơ bên dưới hoặc nhập nhiều nhân viên theo mẫu.</small>
        </div>
        <button
          type="button"
          className="ts-btn"
          onClick={(e) => {
            if (e.currentTarget.form?.dataset.edited === "true") ask(true);
            else excel();
          }}
        >
          <FileSpreadsheet size={17} />
          Nhập Excel
        </button>
        {switching && (
          <div role="alert" className="pp-bar">
            Bỏ nội dung đang nhập để chuyển sang Excel?
            <button type="button" className="ts-btn" onClick={() => ask(false)}>
              Ở lại
            </button>
            <button type="button" className="ts-btn ts-main" onClick={excel}>
              Chuyển sang Excel
            </button>
          </div>
        )}
      </div>
      <DraftAssist />
      <IntakeFields errors={errors} />
    </Popup>
  );
}
export function ContactSummary({ p }: { p: Row }) {
  const { editor, edit, message, d } = useDesk();
  async function copy(v: string) {
    try {
      await navigator.clipboard.writeText(v);
      message("Đã sao chép liên hệ");
    } catch {
      message(
        "Trình duyệt chưa cho phép sao chép. Hãy chọn nội dung và sao chép thủ công.",
      );
    }
  }
  const details = p.info.details ?? {};
  return (
    <div className="pi-summary">
      {d.fields?.some((f) => editor || f.self) && (
        <section className="pp-box pf-work">
          <h3>Thông tin bổ sung</h3>
          <dl>
            {d.fields.map(
              (f, i) =>
                (editor || f.self) && (
                  <div key={i}>
                    <dt>{f.label}</dt>
                    <dd>{p.info.extra?.["x" + i] || "Chưa cập nhật"}</dd>
                  </div>
                ),
            )}
          </dl>
        </section>
      )}
      {inputGroups(intakeDetails).map(({ group, items, Icon }) => {
        const app = group === "Ứng tuyển";
        if (app && !editor) return null;
        const gaps = app ? missingApplication(details) : [];
        const visible = items.filter(
          (f) =>
            details[f.key] ||
            (f.group === "Liên hệ" && ["phone", "workEmail"].includes(f.key)),
        );
        if (!visible.length && !editor) return null;
        return (
          <section key={group} className="pp-box pf-work">
            <h3>
              <Icon size={18} />
              {group}
            </h3>
            {visible.length ? (
              <dl>
                {visible.map((f) => {
                  const v = details[f.key];
                  return (
                    <div key={f.key}>
                      <dt>{f.label}</dt>
                      <dd>
                        {!v ? (
                          f.key === "workEmail" ? (
                            (details.emailStatus ?? "Chưa cập nhật")
                          ) : (
                            "Chưa cập nhật"
                          )
                        ) : f.input ? (
                          <span className="pi-contact">
                            <a
                              href={
                                (f.input === "email" ? "mailto:" : "tel:") + v
                              }
                            >
                              {f.input === "email" ? (
                                <Mail size={15} />
                              ) : (
                                <Phone size={15} />
                              )}
                              {v}
                            </a>
                            <button
                              type="button"
                              aria-label={"Sao chép " + f.label.toLowerCase()}
                              onClick={() => void copy(v)}
                            >
                              <Copy size={14} />
                            </button>
                          </span>
                        ) : f.type === "date" ? (
                          dt(v)
                        ) : (
                          v
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            ) : (
              <small>Chưa có thông tin.</small>
            )}
            {gaps.length > 0 && <small>Cần bổ sung · {gaps.join(", ")}</small>}
            {editor &&
              (gaps.length > 0 ||
                !visible.length ||
                visible.some((f) => !details[f.key])) && (
                <button
                  className="pp-link"
                  onClick={() => edit({ id: p.id, action: "edit" })}
                >
                  Bổ sung {group.toLowerCase()}
                </button>
              )}
          </section>
        );
      })}
    </div>
  );
}
