import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  Building2,
  CheckCircle2,
  ClipboardPaste,
  Contact,
  MapPin,
  Plus,
  Save,
  Tags,
  Trash2,
  UserRoundCheck,
  UserRoundMinus,
  X,
} from "lucide-react";
import {
  customerKey,
  decodeDirectory,
  directoryTable,
  duplicateCodes,
  hasContact,
  parseCustomer,
  parseSheet,
  pasteColumns,
  saveEntries,
  writeDirectory,
  type CustomerInput,
  type Directory,
  type LocalCustomer,
} from "../../lib/crm/customer-demo";
import { customers, reps, type DemoTable } from "../../lib/crm/presentation";
import { DataTable } from "./DataTable";
import { SalesMetrics } from "./SalesMetrics";

function subscribe(notify: () => void) {
  const events = ["storage", "pageshow", "vk-customers"];
  for (const event of events) window.addEventListener(event, notify);
  return () => {
    for (const event of events) window.removeEventListener(event, notify);
  };
}
function snapshot() {
  try {
    return window.localStorage.getItem(customerKey);
  } catch {
    return undefined;
  }
}
type Editor = "create" | "paste" | LocalCustomer;
export function CustomerDirectory({
  table,
  contacts,
  create,
}: {
  table: DemoTable;
  contacts: boolean;
  create: boolean;
}) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const data = useMemo(
    () => (raw === undefined ? undefined : decodeDirectory(raw)),
    [raw],
  );
  const [editor, open] = useState<Editor | null>(
    create && !contacts ? "create" : null,
  );
  const [message, announce] = useState("");
  const [revision, refresh] = useState(0);
  function close() {
    open(null);
    if (create) {
      const url = new URL(window.location.href);
      if (url.hash.includes("?view=new")) url.hash = url.hash.split("?")[0];
      else url.searchParams.delete("view");
      window.history.replaceState(window.history.state, "", url);
    }
  }
  function save(next: Directory, text: string) {
    if (raw === undefined || !data)
      return "Không đọc được dữ liệu đã lưu. Kiểm tra cài đặt trình duyệt.";
    try {
      writeDirectory(window.localStorage, raw, next);
    } catch (error) {
      return error instanceof Error && error.message === "changed"
        ? "Danh sách vừa thay đổi ở thẻ khác. Mở lại hồ sơ trước khi lưu."
        : "Chưa lưu được. Kiểm tra quyền lưu trữ và dung lượng trình duyệt.";
    }
    window.dispatchEvent(new Event("vk-customers"));
    announce(text);
    refresh((value) => value + 1);
    return "";
  }
  const directory = data ? directoryTable(table, data, contacts) : table;
  return (
    <>
      <DirectoryMetrics local={data?.rows ?? []} contacts={contacts} />
      <DataTable
        key={revision}
        data={directory}
        actions={
          !contacts && (
            <>
              <button
                type="button"
                className="customer-button"
                disabled={!data}
                onClick={() => open("paste")}
              >
                <ClipboardPaste size={16} />
                Dán từ Excel
              </button>
              <button
                type="button"
                className="customer-button primary"
                disabled={!data}
                onClick={() => open("create")}
              >
                <Plus size={18} />
                Thêm khách hàng
              </button>
            </>
          )
        }
        notice={
          !data ? (
            <p role="alert" className="customer-notice red">
              Không đọc được danh sách trên trình duyệt. Đã tạm khóa nhập liệu
              để tránh ghi đè.
            </p>
          ) : (
            message && (
              <p role="status" className="customer-notice green">
                <CheckCircle2 size={16} />
                {message}
              </p>
            )
          )
        }
        onEdit={(code) => {
          const record = data?.rows.find((r) => r.code === code);
          if (record) open(record);
        }}
      />
      {editor && data && (
        <CustomerEditor
          editor={editor}
          directory={data}
          save={save}
          onClose={close}
        />
      )}
    </>
  );
}

function DirectoryMetrics({
  local,
  contacts,
}: {
  local: LocalCustomer[];
  contacts: boolean;
}) {
  const rows = [...customers, ...(contacts ? local.filter(hasContact) : local)];
  const distinct = (key: "name" | "city" | "rep" | "role") => {
    return new Set(
      rows
        .map((row) => row[key].trim().toLocaleLowerCase("vi"))
        .filter(Boolean),
    ).size;
  };
  return (
    <SalesMetrics
      label={contacts ? "Tổng quan liên hệ" : "Tổng quan khách hàng"}
      items={[
        {
          title: contacts ? "Liên hệ" : "Khách hàng",
          value: rows.length,
          icon: contacts ? Contact : Building2,
        },
        contacts
          ? { title: "Đơn vị", value: distinct("name"), icon: Building2 }
          : { title: "Khu vực", value: distinct("city"), icon: MapPin },
        {
          title: "Người phụ trách",
          value: distinct("rep"),
          icon: UserRoundCheck,
        },
        contacts
          ? { title: "Chức danh", value: distinct("role"), icon: Tags }
          : {
              title: "Chưa giao",
              value: rows.filter((row) => !row.rep).length,
              icon: UserRoundMinus,
            },
      ]}
    />
  );
}

const profileFields = [
  ["name", "Tên khách hàng / doanh nghiệp", "VD: Công ty Ánh Dương", 160],
  [
    "type",
    "Nhóm khách hàng",
    "Chọn hoặc nhập nhóm",
    120,
    ["Nhà thầu", "Chủ đầu tư", "Đại lý", "Doanh nghiệp", "Cá nhân", "Khác"],
  ],
  ["phone", "Số điện thoại", "Số điện thoại liên hệ", 30],
  ["email", "Email", "ten@example.com", 254],
  ["contact", "Người liên hệ", "Họ và tên", 120],
  ["role", "Chức danh", "VD: Trưởng phòng mua hàng", 120],
  ["city", "Tỉnh / thành phố", "VD: Đà Nẵng", 120],
  ["address", "Địa chỉ", "Số nhà, đường, phường/xã", 250],
  [
    "source",
    "Nguồn khách hàng",
    "Chọn hoặc nhập nguồn",
    120,
    ["Website", "Facebook", "Zalo", "Hội thảo", "Giới thiệu", "Khác"],
  ],
  ["rep", "Nhân viên phụ trách", "Chọn hoặc nhập tên", 120, reps],
  ["taxId", "Mã số thuế", "Nếu có", 30],
] as const;
function Profile({ record }: { record?: LocalCustomer }) {
  return (
    <div className="profile-grid">
      {profileFields.map(([key, label, placeholder, limit, suggestions]) => (
        <label key={key}>
          <span>
            {label}
            {key === "name" && <b> *</b>}
          </span>
          <input
            name={key}
            type={key === "phone" ? "tel" : key === "email" ? "email" : "text"}
            defaultValue={record?.[key]}
            placeholder={placeholder}
            maxLength={limit}
            required={key === "name"}
            list={suggestions ? "vk-" + key : undefined}
          />
          {suggestions && (
            <datalist id={"vk-" + key}>
              {suggestions.map((s) => (
                <option value={s} key={s} />
              ))}
            </datalist>
          )}
        </label>
      ))}
      <label>
        Ghi chú
        <textarea
          rows={2}
          name="notes"
          maxLength={1000}
          placeholder="Nhu cầu, sản phẩm quan tâm…"
          defaultValue={record?.notes}
        />
      </label>
    </div>
  );
}

function CustomerEditor({
  editor,
  directory,
  save,
  onClose,
}: {
  editor: Editor;
  directory: Directory;
  save: (next: Directory, text: string) => string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const record = typeof editor === "object" ? editor : undefined;
  const batch = editor === "paste";
  const [paste, setPaste] = useState("");
  const sheet = useMemo(() => parseSheet(paste), [paste]);
  const [error, warn] = useState("");
  const [duplicates, flag] = useState<string[]>([]);
  const [removing, confirmRemove] = useState(false);
  const [saved, setSaved] = useState("");
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    node?.querySelector<HTMLElement>("input, textarea")?.focus();
  }, []);
  function resetWarnings() {
    flag([]);
    warn("");
    setSaved("");
    confirmRemove(false);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter =
      event.nativeEvent instanceof SubmitEvent
        ? event.nativeEvent.submitter
        : null;
    if (
      record &&
      JSON.stringify(directory.rows.find((r) => r.code === record.code)) !==
        JSON.stringify(record)
    ) {
      warn(
        "Hồ sơ đã thay đổi ở thẻ khác. Hãy đóng và mở lại để xem thông tin mới.",
      );
      return;
    }
    if (removing) {
      if (!record || submitter?.getAttribute("value") !== "delete") return;
      const error = save(
        {
          ...directory,
          rows: directory.rows.filter((r) => r.code !== record.code),
        },
        "Đã xóa hồ sơ " + record.code + " khỏi trình duyệt.",
      );
      if (error) return warn(error);
      dialog.current?.close();
      return;
    }
    let entries: CustomerInput[];
    if (batch) {
      if (!sheet.entries.length || sheet.errors.length)
        return warn("Kiểm tra danh sách trước khi nhập.");
      entries = sheet.entries;
    } else {
      const result = parseCustomer(Object.fromEntries(new FormData(form)));
      if (!result.success) {
        const issue = result.error.issues[0];
        const input = form.elements.namedItem(String(issue.path[0]));
        if (input instanceof HTMLInputElement) input.focus();
        return warn(issue.message);
      }
      entries = [result.data];
    }
    const matches = duplicateCodes(directory, entries, record?.code);
    if (
      matches.length &&
      JSON.stringify(matches) !== JSON.stringify(duplicates)
    ) {
      flag(matches);
      return;
    }
    const next = saveEntries(directory, entries, record?.code);
    const text = batch
      ? "Đã thêm " + entries.length + " khách hàng vào trình duyệt."
      : (record ? "Đã cập nhật " : "Đã thêm ") +
        (record?.code ?? next.rows[0].code) +
        " · " +
        entries[0].name +
        ".";
    const problem = save(next, text);
    if (problem) return warn(problem);
    if (submitter?.getAttribute("value") === "again") {
      form.reset();
      resetWarnings();
      setSaved(text);
      form.querySelector("input")?.focus();
    } else dialog.current?.close();
  }
  const title = batch
    ? "Dán danh sách từ Excel"
    : record
      ? "Hồ sơ " + record.code
      : "Thêm khách hàng";
  return (
    <dialog
      className="panel customer-editor"
      ref={dialog}
      onClose={onClose}
      aria-labelledby="customer-title"
      aria-describedby="local-info"
    >
      <form
        method="dialog"
        onSubmit={submit}
        autoComplete="off"
        onChange={resetWarnings}
      >
        <div className="editor-header">
          <div>
            <h2 id="customer-title">{title}</h2>
            <p id="local-info">
              Chỉ dùng dữ liệu giả định. Hồ sơ lưu riêng trên trình duyệt này.
            </p>
          </div>
          <button
            className="round"
            type="button"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className="editor-fields">
          {batch ? (
            <>
              <p>
                Sao chép tối đa 100 dòng, bỏ hàng tiêu đề. Dán các cột theo thứ
                tự bên dưới. Giữ trống ô chưa có dữ liệu và định dạng số điện
                thoại là văn bản để giữ số 0 đầu.
              </p>
              <ol className="paste-columns">
                {pasteColumns.map((label, i) => (
                  <li key={label}>
                    {i + 1}. {label}
                    {i === 0 && " *"}
                  </li>
                ))}
              </ol>
              <label>
                Dữ liệu từ Excel
                <textarea
                  rows={5}
                  value={paste}
                  onChange={(e) => setPaste(e.target.value)}
                  placeholder="Dán các ô đã sao chép tại đây (Ctrl + V)…"
                />
              </label>
              {sheet.errors.length > 0 && (
                <div className="red" role="alert">
                  {sheet.errors.slice(0, 4).map((text) => (
                    <div key={text}>{text}</div>
                  ))}
                  Chưa lưu dòng nào.
                </div>
              )}
              {sheet.entries.length > 0 && (
                <div className="scroll">
                  <table>
                    <caption>
                      Xem trước · {sheet.entries.length} khách hợp lệ
                    </caption>
                    <thead>
                      <tr>
                        {pasteColumns.map((col) => (
                          <th key={col}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sheet.entries.map((r, i) => (
                        <tr key={i}>
                          {[
                            r.name,
                            r.phone,
                            r.contact,
                            r.email,
                            r.city,
                            r.source,
                          ].map((text, k) => (
                            <td key={k}>{text || "—"}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <Profile record={record} />
          )}
        </div>
        <div className="editor-footer">
          {saved && (
            <p className="green" role="status">
              {saved}
            </p>
          )}
          {error && (
            <p className="red" role="alert">
              {error}
            </p>
          )}
          {duplicates.length > 0 && (
            <p className="duplicate-note" role="alert">
              Có thể trùng với {duplicates.slice(0, 3).join(", ")}. Kiểm tra lại
              tên, số điện thoại, email hoặc mã số thuế trước khi lưu.
            </p>
          )}
          {removing ? (
            <>
              <p role="alert">
                Xóa hồ sơ {record?.code} và liên hệ đi kèm khỏi trình duyệt?
              </p>
              <div className="table-actions">
                <button
                  type="button"
                  className="customer-button"
                  onClick={resetWarnings}
                >
                  Giữ lại
                </button>
                <button
                  type="submit"
                  formNoValidate
                  value="delete"
                  className="customer-button danger"
                >
                  Xác nhận xóa
                </button>
              </div>
            </>
          ) : (
            <div className="table-actions">
              {record && (
                <button
                  type="button"
                  className="customer-button red remove"
                  onClick={() => {
                    resetWarnings();
                    confirmRemove(true);
                  }}
                >
                  <Trash2 size={15} />
                  Xóa
                </button>
              )}
              <button
                type="button"
                className="customer-button"
                onClick={() => dialog.current?.close()}
              >
                Hủy
              </button>
              <button
                type="submit"
                value="save"
                className="customer-button primary"
                disabled={
                  batch && (!sheet.entries.length || !!sheet.errors.length)
                }
              >
                <Save size={16} />
                {duplicates.length
                  ? "Vẫn lưu"
                  : batch
                    ? "Nhập " + sheet.entries.length + " khách hàng"
                    : record
                      ? "Lưu thay đổi"
                      : "Lưu khách hàng"}
              </button>
              {editor === "create" && !duplicates.length && (
                <button type="submit" value="again" className="customer-button">
                  Lưu và thêm tiếp
                </button>
              )}
            </div>
          )}
        </div>
      </form>
    </dialog>
  );
}
