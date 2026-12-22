import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  can,
  eventLabel,
  type Action,
  type GroupEvent,
  type View,
  type Project,
} from "../../lib/group/model";
import {
  type Tab,
  type Book,
  type Thread,
  keyFor,
  notebook,
  readBook,
  emptyBook,
  commands,
  checks,
} from "../../lib/group/chat-hub";
import { fold } from "../../lib/group/chat-work";
import { NewFromMessage, useAgenda } from "./Agenda";
export type HubProps = {
  v: View;
  p: Project;
  thread: Thread;
  submit: (a: Action) => Promise<boolean>;
  busy: boolean;
  forward?: (target: string, text: string) => Promise<boolean>;
};
export type Popup =
  | "compare"
  | "review"
  | "report"
  | "search"
  | "pins"
  | "meeting"
  | "voice"
  | "capture"
  | "translate"
  | "record"
  | "actions"
  | "forward"
  | "call"
  | "ai"
  | "decision";
function watch(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("vk-hub", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("vk-hub", cb);
  };
}
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined;
  }
}
function useController(room: HubProps, show: (info: boolean) => void) {
  const { v, p, thread: t } = room;
  const key = keyFor(p, v.position);
  const raw = useSyncExternalStore(
    watch,
    () => read(key),
    () => null,
  );
  const current = readBook(raw);
  const book = current ?? emptyBook();
  const [issue, fail] = useState("");
  const [tab, select] = useState<Tab>("Tổng quan");
  const [popup, open] = useState<Popup | null>(null);
  const [message, focus] = useState<GroupEvent>();
  const [reply, respond] = useState<GroupEvent>();
  const [version, chooseVersion] = useState(t.file?.id);
  const [width, resize] = useState(392);
  const edit = useContext(NewFromMessage);
  const schedule = useAgenda(v);
  const work = schedule.items.filter((w) => w.project === p.id);
  function save(value: Book) {
    try {
      if (!current || read(key) !== raw) throw Error();
      localStorage.setItem(key, JSON.stringify(notebook.parse(value)));
      window.dispatchEvent(new Event("vk-hub"));
      fail("");
      return true;
    } catch {
      fail("Không thể lưu vào sổ tay. Kiểm tra bộ nhớ hoặc tải lại trang.");
      return false;
    }
  }
  function go(target: Tab) {
    select(target);
    open(null);
    show(true);
  }
  function jump(e: GroupEvent) {
    open(null);
    show(false);
    requestAnimationFrame(() => {
      const node = document.getElementById("event-" + e.id);
      node?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      node?.animate?.(
        [{ backgroundColor: "#f4bc5366" }, { backgroundColor: "transparent" }],
        { duration: 2000 },
      );
    });
  }
  function task(text = "", kind: "task" | "meeting" = "task") {
    open(null);
    edit?.({ kind, text: text.slice(0, 180), project: p.id });
  }
  function run(input: string) {
    const [verb, ...rest] = input.trim().split(/\s+/);
    const cmd = fold(verb),
      text = rest.join(" ");
    if (!commands.some((c) => c[0] === cmd)) return false;
    switch (cmd) {
      case "/viec":
        task(text);
        break;
      case "/hop":
        task(text, "meeting");
        break;
      case "/duyet":
        if (checks(v, p, t).allowed) open("review");
        else go("Thiết kế");
        break;
      case "/banve":
        if (t.sample && t.file) {
          chooseVersion(t.file.id);
          open("compare");
        } else go("Tài liệu");
        break;
      case "/lich":
        go("Công việc");
        break;
      case "/baogia":
      case "/congno":
        go("Tài chính");
        break;
      case "/baocao":
        open("report");
        break;
      default:
        go("Trợ lý AI");
    }
    return true;
  }
  const internal = can(v, "internal");
  const act = (e: GroupEvent) => {
    focus(e);
    open("actions");
  };
  const locked = reply?.action.op === "message" && reply.action.internal;
  const quote = reply ? eventLabel(reply.action).slice(0, 125) : "";
  return {
    ...room,
    book,
    save,
    tab,
    go,
    popup,
    open,
    message,
    act,
    jump,
    task,
    run,
    reply,
    respond,
    locked,
    quote,
    version,
    chooseVersion,
    width,
    resize,
    edit,
    work,
    schedule,
    internal,
    issue: !current
      ? "Sổ tay không đọc được. Đã khóa ghi."
      : issue || schedule.error,
  };
}
export type Hub = ReturnType<typeof useController>;
const Context = createContext<Hub | null>(null);
export const useHub = () => useContext(Context);
export function HubScope({
  room,
  children,
  show,
}: {
  room: HubProps;
  children: ReactNode;
  show: (info: boolean) => void;
}) {
  const hub = useController(room, show);
  return (
    <Context.Provider value={hub}>
      <div className="ph-frame">
        {children}
        {hub.issue && (
          <div role="alert" className="cw-toast">
            {hub.issue}
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
