"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Grid3X3,
  Search,
  CircleHelp,
  Bell,
  BellRing,
  Settings,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  X,
  Check,
  CircleCheck,
  Play,
  Plus,
  Settings2,
  History,
  Network,
  Folder,
  FolderPlus,
  Layers,
  UserMinus,
  UserPlus,
  ArrowUpRight,
  CalendarDays,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Lightbulb,
  LayoutGrid,
  LayoutDashboard,
  Target,
  Boxes,
  Workflow,
  Fingerprint,
  BriefcaseBusiness,
  Megaphone,
  Webhook,
  ListChecks,
  FileCheck2,
  MessageCircle,
  Clock3,
  Send,
  ShieldCheck,
  ShieldAlert,
  Inbox,
  Activity,
  CircleAlert,
  CirclePause,
  Cable,
  PanelLeftOpen,
  PanelLeftClose,
  GitBranch,
  RotateCcw,
  Pencil,
  Copy,
  Pause,
  Trash2,
  GripVertical,
  Maximize2,
  Minus,
  FileText,
  Zap,
  Ellipsis,
  Download,
  Upload,
  Columns3,
  SlidersHorizontal,
  FilePlus2,
  Users,
  SendHorizontal,
  BookOpen,
  Menu,
  BellOff,
  ClipboardList,
  BadgeCheck,
  FileSpreadsheet,
  MessagesSquare,
  ArrowDownUp,
  FolderKanban,
  PencilLine,
  Flag,
  Info,
  CheckCheck,
  ChevronDown,
  Monitor,
  FlaskConical,
} from "lucide-react";
import { Teamspace } from "../Teamspace";
import { LauncherMenu } from "../../../components/crm/Launcher";
import { useTheme } from "../../../components/crm/Appearance";
import {
  HeaderPanel,
  HeaderTools,
  SuiteBrand,
} from "../../../components/crm/SuiteHeader";
import { mountRoom } from "./room";
import { StudioGoals } from "../../goals/StudioGoals";

const glyphs = {
  Grid3X3,
  Search,
  CircleHelp,
  Bell,
  BellRing,
  Settings,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  X,
  Check,
  CircleCheck,
  Play,
  Plus,
  Settings2,
  History,
  Network,
  Folder,
  FolderPlus,
  Layers,
  UserMinus,
  UserPlus,
  ArrowUpRight,
  CalendarDays,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Lightbulb,
  LayoutGrid,
  LayoutDashboard,
  Target,
  Boxes,
  Workflow,
  Fingerprint,
  BriefcaseBusiness,
  Megaphone,
  Webhook,
  ListChecks,
  FileCheck2,
  MessageCircle,
  Clock3,
  Send,
  ShieldCheck,
  ShieldAlert,
  Inbox,
  Activity,
  CircleAlert,
  CirclePause,
  Cable,
  PanelLeftOpen,
  PanelLeftClose,
  GitBranch,
  RotateCcw,
  Pencil,
  Copy,
  Pause,
  Trash2,
  GripVertical,
  Maximize2,
  Minus,
  FileText,
  Zap,
  Ellipsis,
  Download,
  Upload,
  Columns3,
  SlidersHorizontal,
  FilePlus2,
  Users,
  SendHorizontal,
  BookOpen,
  Menu,
  BellOff,
  ClipboardList,
  BadgeCheck,
  FileSpreadsheet,
  MessagesSquare,
  ArrowDownUp,
  FolderKanban,
  PencilLine,
  Flag,
  Info,
  CheckCheck,
  ChevronDown,
  Monitor,
  FlaskConical,
};
const APP_NAME = "Workflow";
function subscribe(change: () => void) {
  window.addEventListener("ts-view", change);
  window.addEventListener("popstate", change);
  return () => {
    window.removeEventListener("ts-view", change);
    window.removeEventListener("popstate", change);
  };
}
function getMode() {
  const q = new URLSearchParams(location.search);
  if (q.get("studio") === "goals")
    return q.get("role") === "director" ? "director" : "manager";
  if (
    q.has("classic") ||
    q.has("unit") ||
    q.has("view") ||
    q.has("q") ||
    q.has("period") ||
    q.has("quick") ||
    (q.has("tab") && q.get("tab") !== "automation") ||
    (q.has("role") &&
      q.get("role") !== "manager" &&
      q.get("role") !== "director")
  )
    return "operations";
  if (q.get("role") === "director") return "director";
  return "manager";
}
export function WorkflowPreview({ portable = false }: { portable?: boolean }) {
  const mode = useSyncExternalStore(subscribe, getMode, () => "loading");
  if (mode === "loading")
    return (
      <p role="status" className="ts-blocked">
        Đang mở Workflow…
      </p>
    );
  if (mode === "operations")
    return (
      <div className="workflow-operations">
        <Teamspace app="workflow" portable={portable} />
      </div>
    );
  return <Room key={mode} actor={mode} portable={portable} />;
}
function Room({ actor, portable }: { actor: string; portable: boolean }) {
  const [light, toggle] = useTheme(),
    [notice, count] = useState(0),
    [goals, showGoals] = useState(false);
  const host = useRef<HTMLDivElement>(null),
    controls = useRef<ReturnType<typeof mountRoom> | null>(null);
  const home = portable ? "workflow.html" : "/workflow";
  const open = (key: string) => controls.current?.open(key);
  useEffect(() => {
    if (!host.current) return;
    const api = mountRoom(host.current, home, actor, count, showGoals);
    controls.current = api;
    return () => {
      api.dispose();
      controls.current = null;
    };
  }, [actor, home]);
  return (
    <div className={"wa-shell " + (light ? "light" : "wa-dark")}>
      <div className={"shell ts wa-header" + (light ? " light" : "")}>
        <LauncherMenu suite="workflow" portable={portable} light={light} />
        <header className="ts-head vn-head">
          <SuiteBrand href={home}>
            <span>{APP_NAME}</span>
          </SuiteBrand>
          <HeaderTools
            light={light}
            toggle={toggle}
            search={{
              label: "Tìm luồng, mã phiếu…",
              run: () => open("search"),
            }}
            create={
              actor === "manager"
                ? { label: "Thêm luồng", run: () => open("new") }
                : undefined
            }
            settings={{
              label: "Thiết lập Workflow",
              run: () => open("go:settings"),
            }}
            center={portable ? "settings.html" : "/settings"}
            bell={
              <HeaderPanel title="Thông báo Workflow" count={notice}>
                <button onClick={() => open("alerts")}>
                  Xem thông báo ({notice})
                </button>
              </HeaderPanel>
            }
            account={
              <HeaderPanel
                title="Vai trò mẫu"
                account={actor === "manager" ? "QL" : "GĐ"}
              >
                <p>Chỉ dùng dữ liệu giả trên trình duyệt</p>
                <a href={home}>Quản lý · thiết kế luồng</a>
                <a href={home + "?role=director"}>Giám đốc · xem và duyệt</a>
                <a href={home + "?tab=work&role=VNK01"}>
                  Nhân viên · việc của tôi
                </a>
              </HeaderPanel>
            }
            extras={
              <>
                <button onClick={() => open("help")}>Hướng dẫn Workflow</button>
                <button onClick={() => open("alerts")}>Thông báo</button>
              </>
            }
          />
        </header>
      </div>
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        style={{ position: "absolute" }}
      >
        {Object.entries(glyphs).map(([key, Icon]) => (
          <symbol key={key} id={"aw-" + key} viewBox="0 0 24 24">
            <Icon width="24" height="24" strokeWidth={1.85} />
          </symbol>
        ))}
      </svg>
      <div className="wa-surface" ref={host}>
        {goals && (
          <StudioGoals
            home={home}
            portable={portable}
            director={actor === "director"}
          />
        )}
      </div>
    </div>
  );
}
