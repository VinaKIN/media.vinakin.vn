import {
  useLayoutEffect,
  useRef,
  type ReactNode,
  type ComponentProps,
} from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  FilePenLine,
  GripVertical,
  House,
  Inbox,
  Mail,
  MailWarning,
  MessagesSquare,
  OctagonAlert,
  Send,
  Settings,
  Star,
  Trash2,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import type { AppId, Box } from "./config";

export const appIcons: Record<AppId, LucideIcon> = {
  home: House,
  chat: MessagesSquare,
  sales: BriefcaseBusiness,
  marketing: ChartNoAxesCombined,
  work: Workflow,
  people: Users,
  settings: Settings,
};
export const boxIcons: Record<Box, LucideIcon> = {
  inbox: Inbox,
  drafts: FilePenLine,
  sent: Send,
  starred: Star,
  important: OctagonAlert,
  all: Mail,
  archive: Archive,
  spam: MailWarning,
  trash: Trash2,
};
export function IconButton({
  label,
  icon: Icon,
  className = "",
  ...props
}: ComponentProps<"button"> & { label: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      className={"vm-icon " + className}
      title={label}
      aria-label={label}
      {...props}
    >
      <Icon aria-hidden />
    </button>
  );
}
export function Avatar({ text, color }: { text: string; color: string }) {
  return (
    <span className="vm-avatar" style={{ background: color }} aria-hidden>
      {text}
    </span>
  );
}
export function Dialog({
  title,
  close,
  children,
  actions,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  actions?: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    const opener = document.activeElement;
    node.showModal();
    node.querySelector<HTMLInputElement>('input[type="text"]')?.focus();
    return () => {
      node.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={drawer ? "vm-dialog vm-drawer" : "vm-dialog"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="vm-dialog-body">
        <div className="vm-dialog-title">
          <strong>{title}</strong>
          <IconButton label="Đóng" icon={X} onClick={close} />
        </div>
        <div className="vm-dialog-in">{children}</div>
        {actions && <div className="vm-actions">{actions}</div>}
      </div>
    </dialog>
  );
}
export function SortItem({
  label,
  group,
  index,
  total,
  reorder,
  children,
}: {
  label: string;
  group: string;
  index: number;
  total: number;
  reorder: (from: number, to: number) => void;
  children: ReactNode;
}) {
  const type = "application/x-vk-mail-" + group;
  return (
    <div
      className="vm-sort"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(type)) e.preventDefault();
      }}
      onDrop={(e) => {
        const n = e.dataTransfer.getData(type);
        if (!n) return;
        e.preventDefault();
        reorder(Number(n), index);
      }}
    >
      <span
        draggable
        className="vm-grip"
        title={"Kéo để sắp xếp " + label}
        onDragStart={(e) => {
          e.dataTransfer.setData(type, String(index));
          e.dataTransfer.effectAllowed = "move";
        }}
      >
        <GripVertical />
      </span>
      <div className="vm-grow">{children}</div>
      <IconButton
        label={"Đưa lên · " + label}
        icon={ArrowUp}
        disabled={!index}
        onClick={() => reorder(index, index - 1)}
      />
      <IconButton
        label={"Đưa xuống · " + label}
        icon={ArrowDown}
        disabled={index === total - 1}
        onClick={() => reorder(index, index + 1)}
      />
    </div>
  );
}
