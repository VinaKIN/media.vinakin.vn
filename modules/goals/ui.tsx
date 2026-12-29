import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
  type ComponentProps,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  GripVertical,
  Search,
} from "lucide-react";
import { who, orgs, staff, fold, nf } from "./logic/model";
export function Icon({
  label,
  children,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      {...props}
      className={"gi " + (props.className || "")}
      aria-label={label}
      data-tip={label}
      title={label}
    >
      {children}
    </button>
  );
}
export function Modal({
  title,
  close,
  children,
  footer,
  width = 520,
  sub,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  sub?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="gm"
      ref={ref}
      style={{ width }}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <header>
        <div>
          <h2>{title}</h2>
          {sub && <small>{sub}</small>}
        </div>
        <Icon label="Đóng" onClick={close}>
          <X />
        </Icon>
      </header>
      <div className="gbody">{children}</div>
      {footer && <footer>{footer}</footer>}
    </dialog>
  );
}
export function Confirm({
  text,
  yes,
  no,
  label = "Bỏ thay đổi",
}: {
  text: string;
  yes: () => void;
  no: () => void;
  label?: string;
}) {
  return (
    <Modal
      title="Xác nhận"
      close={no}
      width={410}
      footer={
        <>
          <button onClick={no}>Quay lại</button>
          <button className="danger" onClick={yes}>
            {label}
          </button>
        </>
      }
    >
      {text}
    </Modal>
  );
}
export function Query({
  q,
  set,
  hint,
}: {
  q: string;
  set: (s: string) => void;
  hint: string;
}) {
  return (
    <label className="gquery">
      <Search />
      <input
        type="search"
        value={q}
        onChange={(e) => set(e.target.value)}
        placeholder={hint}
        aria-label={hint}
      />
    </label>
  );
}
export function Avatar({ id }: { id: string }) {
  return (
    <span className="gavatar" data-id={id}>
      {who(id)
        .split(" ")
        .slice(-2)
        .map((x) => x[0])
        .join("")}
    </span>
  );
}
export function Owner({ id, job = false }: { id: string; job?: boolean }) {
  const p = staff.find((x) => x.id === id);
  return (
    <span className="gowner">
      <Avatar id={id} />
      <span>
        {who(id)}
        {job && p && (
          <small>
            {p.id} - {p.job}
          </small>
        )}
      </span>
    </span>
  );
}
export function Gauge({
  value,
  color = "#245fdf",
}: {
  value: number | null;
  color?: string;
}) {
  return (
    <span className="ggauge" style={{ "--tint": color } as CSSProperties}>
      <i>
        <b
          style={{
            width:
              Math.max(
                0,
                Math.min(100, ((value ?? 0) / Math.max(100, value ?? 0)) * 100),
              ) + "%",
          }}
        />
        {(value ?? 0) > 100 && <em style={{ left: 10000 / value! + "%" }} />}
      </i>
      <strong>{value === null ? "—" : nf(value) + "%"}</strong>
    </span>
  );
}
export function Pop({
  children,
  close,
  cls = "",
}: {
  children: ReactNode;
  close: () => void;
  cls?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const cancel = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    const away = (e: PointerEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", cancel);
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("keydown", cancel);
      document.removeEventListener("pointerdown", away);
    };
  }, [close]);
  return (
    <div className={"gpop " + cls} ref={ref}>
      {children}
    </div>
  );
}
export function Sortable<T>({
  list,
  set,
  render,
  match = () => true,
}: {
  list: T[];
  set: (list: T[]) => void;
  render: (x: T, i: number) => ReactNode;
  match?: (x: T) => boolean;
}) {
  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= list.length) return;
    const copy = [...list];
    copy.splice(to, 0, ...copy.splice(from, 1));
    set(copy);
  };
  return (
    <div className="gsort">
      {list.map(
        (x, i) =>
          match(x) && (
            <div
              key={i}
              draggable
              onDragStart={(e) =>
                e.dataTransfer.setData("application/x-vk-goal", String(i))
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const v = e.dataTransfer.getData("application/x-vk-goal");
                if (v) move(+v, i);
              }}
            >
              <GripVertical />
              {render(x, i)}
              <Icon label="Lên" disabled={!i} onClick={() => move(i, i - 1)}>
                <ChevronUp />
              </Icon>
              <Icon
                label="Xuống"
                disabled={i === list.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ChevronDown />
              </Icon>
            </div>
          ),
      )}
    </div>
  );
}
export function ObjectPane({
  owner,
  personal,
  choose,
  hide,
  user,
}: {
  owner: string;
  personal: boolean;
  choose: (x: string) => void;
  hide: () => void;
  user: string;
}) {
  const [q, search] = useState(""),
    [org, unit] = useState(""),
    [open, expand] = useState(true);
  const people = staff.filter(
    (x) =>
      x.id !== user &&
      (!org || org === "ct" || x.org === org) &&
      fold(x.name + " " + x.id).includes(fold(q)),
  );
  const row = (id: string) => (
    <button
      key={id}
      className={owner === id ? "chosen" : ""}
      onClick={() => choose(id)}
    >
      <Owner id={id} job />
    </button>
  );
  return (
    <aside className="gobjects">
      <div className="grow">
        <h3>{personal ? "Của tôi" : "Cơ cấu tổ chức"}</h3>
        <Icon label="Ẩn đối tượng" onClick={hide}>
          <ChevronLeft />
        </Icon>
      </div>
      {personal && (
        <>
          {row(user)}
          <h3>Người khác</h3>
        </>
      )}
      <Query
        q={q}
        set={search}
        hint={personal ? "Tìm kiếm nhân viên" : "Tìm kiếm"}
      />
      {personal ? (
        <>
          <select
            aria-label="Tất cả đơn vị"
            value={org}
            onChange={(e) => unit(e.target.value)}
          >
            <option value="">Tất cả đơn vị</option>
            {orgs.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          {people.length ? (
            people.map((x) => row(x.id))
          ) : (
            <p>Không có dữ liệu</p>
          )}
        </>
      ) : (
        <>
          <div className="grow">
            <Icon label="Mở/thu đơn vị" onClick={() => expand(!open)}>
              {open ? <ChevronDown /> : <ChevronRight />}
            </Icon>
            {row("ct")}
          </div>
          {(open || q) &&
            orgs
              .slice(1)
              .filter((x) => fold(x.name).includes(fold(q)))
              .map((x) => (
                <div className="gindent" key={x.id}>
                  {row(x.id)}
                </div>
              ))}
        </>
      )}
    </aside>
  );
}
